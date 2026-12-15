import logging
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

import nh3
from mysql.connector import Error, IntegrityError

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import meets as meet_repository

logger = logging.getLogger(__name__)

def sanitize_description(content):
    return nh3.clean(
        content,
        tags={"p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "blockquote", "a", "img", "table", "thead", "tbody", "tr", "th", "td", "hr"},
        attributes={"a": {"href", "title", "target"}, "img": {"src", "alt", "title", "width", "height"}, "th": {"colspan", "rowspan"}, "td": {"colspan", "rowspan"}},
        url_schemes={"http", "https", "mailto"},
        link_rel="noopener noreferrer",
    )

def _with_database(get_connection, operation, *, write=False, error_message="Rad s meetovima nije uspio. Poku\u0161ajte ponovno kasnije."):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        result = operation(cursor, connection)
        if write:
            connection.commit()
        return result
    except ApplicationError:
        if write:
            connection.rollback()
        raise
    except IntegrityError as exc:
        if write:
            connection.rollback()
        raise ApplicationError(409, "Operacija nije mogu\u0107a zbog povezanih zapisa ili neispravnih referenci.") from exc
    except Error as exc:
        if write:
            connection.rollback()
        logger.exception("Operacija nad bazom podataka za susret nije uspjela.")
        raise ApplicationError(500, error_message) from exc
    finally:
        close_database(cursor, connection)

def _now():
    return datetime.now(ZoneInfo("Europe/Zagreb")).replace(tzinfo=None)

def list_meets(get_connection, *, private, query, city, status=None, upcoming=False, limit=None):
    def operation(cursor, _connection):
        meets, cities = meet_repository.list_meets(
            cursor, private, query, city, status, upcoming, limit, _now()
        )
        for meet in meets:
            meet["opis"] = sanitize_description(meet.get("opis") or "")
        return {"meets": meets, "cities": cities}
    return _with_database(get_connection, operation)

def create_meet(get_connection, admin_id, data):
    def operation(cursor, _connection):
        values = data.model_dump()
        meet_id = meet_repository.insert_meet(
            cursor, admin_id, "meet-" + uuid.uuid4().hex, values
        )
        return {"success": True, "id": meet_id}
    return _with_database(get_connection, operation, write=True)

def update_meet(get_connection, meet_id, data):
    def operation(cursor, _connection):
        if meet_repository.get_for_update(cursor, meet_id) is None:
            raise ApplicationError(404, "Meet nije prona\u0111en.")
        meet_repository.update_meet(cursor, meet_id, data.model_dump())
        return {"success": True, "id": meet_id}
    return _with_database(get_connection, operation, write=True)

def change_meet_status(get_connection, meet_id, status):
    def operation(cursor, _connection):
        if meet_repository.get_for_update(cursor, meet_id) is None:
            raise ApplicationError(404, "Meet nije prona\u0111en.")
        meet_repository.set_meet_status(cursor, meet_id, status)
        return {"success": True, "id": meet_id, "status": status}
    return _with_database(get_connection, operation, write=True)

def remove_meet(get_connection, meet_id):
    def operation(cursor, _connection):
        if meet_repository.get_for_update(cursor, meet_id) is None:
            raise ApplicationError(404, "Meet nije prona\u0111en.")
        meet_repository.delete_meet(cursor, meet_id)
    return _with_database(get_connection, operation, write=True)

def archive_finished_meets(get_connection):
    connection = get_connection()
    if connection is None:
        logger.error("Baza podataka nije dostupna tijekom arhiviranja susreta.")
        return
    cursor = None
    try:
        cursor = connection.cursor(prepared=True)
        count = meet_repository.archive_finished(cursor, _now())
        connection.commit()
        if count:
            logger.info("Arhivirani zavrseni susreti: %s", count)
    except Error:
        connection.rollback()
        logger.exception("Automatsko arhiviranje susreta nije uspjelo.")
    finally:
        close_database(cursor, connection)

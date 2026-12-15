import logging

from mysql.connector import Error

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import categories as repository
from backend.services.slugs import generate_slug

logger = logging.getLogger(__name__)

def _open(get_connection):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\\u0107e povezivanje s bazom podataka.")
    return connection

def list_categories(get_connection, search, page, per_page):
    connection = _open(get_connection)
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        total, items = repository.list_categories(cursor, search.strip() if search else "", page, per_page)
        result = {"status": "success", "total": total, "categories": items}
        if page is not None:
            result.update({
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page,
            })
        return result
    except Error as exc:
        logger.exception("Dohvacanje popisa kategorija iz baze nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri dohva\u0107anju kategorija.") from exc
    finally:
        close_database(cursor, connection)

def create_category(get_connection, name):
    connection = _open(get_connection)
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        slug = generate_slug(name)
        if repository.find_by_name_or_slug(cursor, name, slug):
            raise ApplicationError(409, "Kategorija s tim nazivom ve\u0107 postoji.")
        category_id = repository.insert_category(cursor, name, slug)
        connection.commit()
        return {"status": "success", "message": "Kategorija je uspje\u0161no dodana.",
                "category": {"id": category_id, "name": name, "slug": slug}}
    except ApplicationError:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("Stvaranje kategorije u bazi nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri dodavanju kategorije.") from exc
    finally:
        close_database(cursor, connection)

def update_category(get_connection, category_id, name):
    connection = _open(get_connection)
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        if not repository.category_exists(cursor, category_id):
            raise ApplicationError(404, "Kategorija ne postoji.")
        slug = generate_slug(name)
        if repository.slug_conflict(cursor, name, slug, category_id):
            raise ApplicationError(409, "Druga kategorija ve\u0107 koristi taj naziv.")
        repository.rename_category(cursor, category_id, name, slug)
        connection.commit()
        return {"status": "success", "message": "Kategorija je uspje\u0161no a\u017eurirana.",
                "category": {"id": category_id, "name": name, "slug": slug}}
    except ApplicationError:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("Azuriranje kategorije u bazi nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri ure\u0111ivanju kategorije.") from exc
    finally:
        close_database(cursor, connection)

def delete_category(get_connection, category_id):
    connection = _open(get_connection)
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        category = repository.get_category_for_update(cursor, category_id)
        if category is None:
            raise ApplicationError(404, "Kategorija ne postoji.")
        if repository.count_category_news(cursor, category_id) > 0:
            raise ApplicationError(409, "Kategoriju nije mogu\u0107e obrisati jer postoje povezane novosti.")
        repository.delete_category(cursor, category_id)
        connection.commit()
        return {"status": "success", "message": "Kategorija je uspje\u0161no obrisana.",
                "deleted_category": {"id": category_id, "name": category["naziv"]}}
    except ApplicationError:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("Brisanje kategorije iz baze nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri brisanju kategorije.") from exc
    finally:
        close_database(cursor, connection)

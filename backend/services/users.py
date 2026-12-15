import logging

from mysql.connector import Error

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import users as users_repository
from backend.repositories import auth as auth_repository

logger = logging.getLogger(__name__)

def load_session_user(get_connection, user_id):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije moguće povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        user = auth_repository.find_session_user(cursor, user_id)
        if not user or not user["aktivan"]:
            return None
        return user
    except Error as exc:
        logger.exception("Dohvacanje korisnika iz sesije nije uspjelo.")
        raise ApplicationError(500, "Provjera korisničkog računa nije uspjela.") from exc
    finally:
        close_database(cursor, connection)

def list_admin_users(get_connection, page, per_page, search, role_id, active):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije moguće povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        users, total = users_repository.list_users(
            cursor, page, per_page, search.strip(), role_id, active
        )
        return {
            "success": True,
            "users": users,
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "total_pages": (total + per_page - 1) // per_page,
            },
        }
    except Error as exc:
        logger.exception("Dohvacanje popisa korisnika iz baze nije uspjelo.")
        raise ApplicationError(500, "Došlo je do pogreške pri dohvaćanju korisnika.") from exc
    finally:
        close_database(cursor, connection)

def update_user_access(
    get_connection, user_id, admin_id, field, value,
    self_change_message, last_admin_message, database_error_message,
):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije moguće povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        user = users_repository.get_user_for_update(cursor, user_id)
        if user is None:
            raise ApplicationError(404, "Korisnik nije pronađen.")

        removing_admin_role = field == "uloga_id" and user["uloga_id"] == 3 and value != 3
        deactivating_admin = field == "aktivan" and not value and user["uloga_id"] == 3
        if user["id"] == admin_id and (field == "uloga_id" or not value):
            raise ApplicationError(400, self_change_message)

        if (removing_admin_role or deactivating_admin) and user["aktivan"]:
            admins = users_repository.get_active_admins_for_update(cursor)
            if len(admins) <= 1:
                raise ApplicationError(400, last_admin_message)

        users_repository.update_access_field(cursor, user_id, field, value)
        connection.commit()
    except ApplicationError:
        connection.rollback()
        raise
    except Error as exc:
        logger.exception("Azuriranje pristupa korisnika nije uspjelo.")
        connection.rollback()
        raise ApplicationError(500, database_error_message) from exc
    finally:
        close_database(cursor, connection)

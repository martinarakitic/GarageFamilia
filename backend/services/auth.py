import logging
import secrets

from mysql.connector import Error, IntegrityError
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import auth as auth_repository

logger = logging.getLogger(__name__)
password_hash = PasswordHash((Argon2Hasher(), BcryptHasher()))
DUMMY_PASSWORD_HASH = password_hash.hash(secrets.token_urlsafe(32))

def verify_password(password, hashed):
    try:
        return password_hash.verify(password, hashed or DUMMY_PASSWORD_HASH)
    except UnknownHashError:
        return False

def _with_database(get_connection, operation, *, write=False, error_message="Operacija nije uspjela.", conflict_message=None):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        result = operation(cursor)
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
        raise ApplicationError(409, conflict_message or "Podaci se ve\u0107 koriste.") from exc
    except Error as exc:
        if write:
            connection.rollback()
        logger.exception("Operacija baze podataka za autentikaciju ili profil nije uspjela.")
        raise ApplicationError(500, error_message) from exc
    finally:
        close_database(cursor, connection)

def register(get_connection, user):
    def operation(cursor):
        if not auth_repository.country_exists(cursor, user.drzava_id):
            raise ApplicationError(422, "Odabrana dr\u017eava nije valjana.")
        if auth_repository.account_exists(cursor, user.korisnicko_ime, user.email):
            raise ApplicationError(409, "Korisni\u010dko ime ili email ve\u0107 postoje.")
        auth_repository.create_account(cursor, user, password_hash.hash(user.lozinka))
        return {"status": "success", "message": "Ra\u010dun je uspje\u0161no kreiran."}
    return _with_database(get_connection, operation, write=True,
                          error_message="Do\u0161lo je do pogre\u0161ke prilikom registracije.",
                          conflict_message="Korisni\u010dko ime ili email ve\u0107 postoje.")

def login(get_connection, credentials):
    def operation(cursor):
        account = auth_repository.find_login_account(cursor, credentials.login)
        valid = verify_password(credentials.password, account["lozinka_hash"] if account else None)
        if account is None or not valid:
            raise ApplicationError(401, "Neispravni podaci za prijavu.")
        if not account["aktivan"]:
            raise ApplicationError(403, "Va\u0161 korisni\u010dki ra\u010dun je deaktiviran.")
        _, updated_hash = password_hash.verify_and_update(credentials.password, account["lozinka_hash"])
        if updated_hash:
            auth_repository.update_password_hash(cursor, account["id"], updated_hash)
        auth_repository.record_login(cursor, account["id"])
        return {"id": account["id"], "korisnicko_ime": account["korisnicko_ime"],
                "email": account["email"], "uloga": account["uloga"]}
    return _with_database(get_connection, operation, write=True,
                          error_message="Do\u0161lo je do pogre\u0161ke prilikom prijave.")

def current_user(get_connection, user_id):
    def operation(cursor):
        user = auth_repository.find_user(cursor, user_id)
        if not user or not user["aktivan"]:
            raise ApplicationError(401, "Korisni\u010dki ra\u010dun nije dostupan.")
        return {"status": "success", "user": {key: user[key] for key in
                ("id", "korisnicko_ime", "email", "uloga")}}
    return _with_database(get_connection, operation, error_message="Dohva\u0107anje korisnika nije uspjelo.")

def profile(get_connection, user_id):
    def operation(cursor):
        data = auth_repository.get_profile(cursor, user_id)
        if data is None:
            raise ApplicationError(404, "Profil nije prona\u0111en.")
        return {"success": True, "profile": data}
    return _with_database(get_connection, operation, error_message="Dohva\u0107anje profila nije uspjelo.")

def update_profile(get_connection, user_id, submitted):
    updates = dict(submitted)
    updates.pop("grad", None)
    if not updates:
        raise ApplicationError(400, "Nema podataka za a\u017euriranje.")
    if any(value is None for key, value in updates.items() if key != "drzava_id"):
        raise ApplicationError(422, "Tekstualna polja profila ne mogu biti prazna.")
    def operation(cursor):
        if updates.get("drzava_id") is not None and not auth_repository.country_exists(cursor, updates["drzava_id"]):
            raise ApplicationError(422, "Odabrana dr\u017eava nije valjana.")
        auth_repository.update_profile(cursor, user_id, updates)
        return {"success": True, "message": "Profil je uspje\u0161no a\u017euriran."}
    return _with_database(get_connection, operation, write=True,
                          error_message="A\u017euriranje profila nije uspjelo.",
                          conflict_message="Korisni\u010dko ime ili e-mail ve\u0107 se koriste.")

def change_password(get_connection, user_id, data):
    def operation(cursor):
        account = auth_repository.find_password_hash(cursor, user_id)
        if account is None:
            raise ApplicationError(404, "Korisni\u010dki ra\u010dun nije prona\u0111en.")
        if not verify_password(data.current_password, account["lozinka_hash"]):
            raise ApplicationError(400, "Trenutna lozinka nije ispravna.")
        if verify_password(data.new_password, account["lozinka_hash"]):
            raise ApplicationError(400, "Nova lozinka mora se razlikovati od trenutne.")
        auth_repository.update_password_and_revoke_sessions(
            cursor, user_id, password_hash.hash(data.new_password)
        )
        return {"success": True, "message": "Lozinka je uspje\u0161no promijenjena."}
    return _with_database(get_connection, operation, write=True,
                          error_message="Do\u0161lo je do pogre\u0161ke pri promjeni lozinke.")

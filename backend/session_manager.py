import hashlib
import json
import logging
import os
import re
import secrets

from http.cookies import SimpleCookie

from backend.db import close_database, get_connection
from backend.config import COOKIE_HTTPS_ONLY, PRODUCTION, SESSION_COOKIE, SESSION_MAX_AGE
from backend.repositories import sessions as session_repository

logger = logging.getLogger(__name__)

SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")

def hash_session_id(session_id: str) -> str:
    return hashlib.sha256(session_id.encode("utf-8")).hexdigest()

def serialize_session(session_data: dict) -> str:
    return json.dumps(
        session_data,
        ensure_ascii=False,
        separators=(",", ":")
    )

def read_cookie(headers):
    cookie_header = None
    for name, value in headers:
        if name.lower() == b"cookie":
            cookie_header = value.decode("latin-1")
            break
    if not cookie_header:
        return None
    try:
        cookie = SimpleCookie()
        cookie.load(cookie_header)
        morsel = cookie.get(SESSION_COOKIE)
        if morsel is None:
            return None
        session_id = morsel.value
        if not SESSION_ID_PATTERN.fullmatch(session_id):
            return None
        return session_id
    except Exception:
        return None

def load_session(session_id):
    connection = get_connection()
    if connection is None:
        raise RuntimeError("Baza podataka nije dostupna.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        session_hash = hash_session_id(session_id)
        result = session_repository.load_session(cursor, session_hash)
        if not result:
            return None
        data = result["session_data"]

        if isinstance(data, (bytes, bytearray, memoryview)):
            data = bytes(data).decode("utf-8")
        if isinstance(data, str):
            data = json.loads(data)
        if not isinstance(data, dict):
            return None

        session_repository.touch_session(cursor, session_hash)
        connection.commit()
        return data
    except Exception:
        connection.rollback()
        raise
    finally:
        close_database(cursor, connection)

def save_session(session_id, session_data, old_session_id=None):
    connection = get_connection()
    if connection is None:
        raise RuntimeError("Baza podataka nije dostupna.")
    cursor = None
    try:
        cursor = connection.cursor(prepared=True)
        if old_session_id:
            session_repository.delete_session(
                cursor, hash_session_id(old_session_id)
            )
            if cursor.rowcount != 1:
                raise RuntimeError("Prethodna sesija više nije valjana.")
        session_repository.create_session(
            cursor,
            hash_session_id(session_id),
            _session_user_id(session_data),
            serialize_session(session_data),
        )
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        close_database(cursor, connection)

def _session_user_id(session_data):
    user_id = session_data.get("user_id")
    if isinstance(user_id, int) and not isinstance(user_id, bool) and user_id > 0:
        return user_id
    return None

def delete_session(session_id):
    connection = get_connection()
    if connection is None:
        raise RuntimeError("Baza podataka nije dostupna.")
    cursor = None
    try:
        cursor = connection.cursor(prepared=True)
        session_repository.delete_session(cursor, hash_session_id(session_id))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        close_database(cursor, connection)

def cookie_header(session_id=None):
    secure = PRODUCTION or COOKIE_HTTPS_ONLY
    if session_id:
        value = (
            f"{SESSION_COOKIE}={session_id}; "
            f"Max-Age={SESSION_MAX_AGE}; "
            "Path=/; HttpOnly; SameSite=Lax"
        )
        if secure:
            value += "; Secure"
        return value
    value = (
        f"{SESSION_COOKIE}=; "
        "Max-Age=0; "
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT; "
        "Path=/; HttpOnly; SameSite=Lax"
    )
    if secure:
        value += "; Secure"
    return value

class SessionManagerMiddleware:
    def __init__(self, app):
        self.app = app
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        cookie_present = any(
            name.lower() == b"cookie"
            and SESSION_COOKIE.encode("ascii") in value
            for name, value in scope.get("headers", [])
        )
        old_session_id = read_cookie(scope.get("headers", []))
        invalid_cookie = cookie_present and not old_session_id
        try:
            if old_session_id:
                session_data = load_session(old_session_id)
                if session_data is None:
                    invalid_cookie = True
                    old_session_id = None
                    session_data = {}
            else:
                session_data = {}
        except Exception:
            logger.exception("Dohvaćanje sesije nije uspjelo.")
            await self.send_error(send)
            return
        original_data = serialize_session(session_data)
        scope["session"] = session_data
        session_failed = False
        async def send_with_session(message):
            nonlocal session_failed
            if session_failed:
                return
            if message["type"] != "http.response.start":
                await send(message)
                return
            current_data = scope["session"]
            current_serialized = serialize_session(current_data)
            headers = list(message.get("headers", []))
            try:
                if not current_data:
                    if old_session_id:
                        delete_session(old_session_id)

                    if old_session_id or invalid_cookie:
                        headers.append(
                            (
                                b"set-cookie",
                                cookie_header().encode("latin-1")
                            )
                        )
                elif current_serialized != original_data:
                    new_session_id = secrets.token_urlsafe(32)
                    save_session(
                        new_session_id,
                        current_data,
                        old_session_id
                    )
                    headers.append(
                        (
                            b"set-cookie",
                            cookie_header(new_session_id).encode("latin-1")
                        )
                    )
            except Exception:
                logger.exception("Spremanje sesije nije uspjelo.")
                session_failed = True
                await self.send_error(send)
                return
            message["headers"] = headers
            await send(message)
        await self.app(scope, receive, send_with_session)
    @staticmethod
    async def send_error(send):
        body = json.dumps({
            "detail": "Upravljanje sesijom trenutačno nije dostupno."
        }).encode("utf-8")
        await send({
            "type": "http.response.start",
            "status": 503,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii"))
            ]
        })
        await send({
            "type": "http.response.body",
            "body": body
        })

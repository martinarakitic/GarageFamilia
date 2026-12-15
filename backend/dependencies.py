from fastapi import HTTPException, Request

from backend.db import get_connection
from backend.errors import ApplicationError
from backend.services.permissions import require_admin_role, require_news_role
from backend.services.users import load_session_user

def get_session_user(request: Request):
    user_id = request.session.get("user_id")
    if not isinstance(user_id, int) or user_id <= 0:
        request.session.clear()
        raise HTTPException(status_code=401, detail="Za pristup je potrebna prijava.")
    try:
        user = load_session_user(get_connection, user_id)
    except ApplicationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.public_message,
        ) from error
    if user is None:
        request.session.clear()
        raise HTTPException(status_code=401, detail="Korisni\u010dki ra\u010dun nije dostupan.")
    return user

def require_news_access(request: Request):
    user = get_session_user(request)
    try:
        return require_news_role(user)
    except ApplicationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

def require_admin_access(request: Request):
    user = get_session_user(request)
    try:
        return require_admin_role(user)
    except ApplicationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error
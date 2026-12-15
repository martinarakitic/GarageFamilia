from fastapi import HTTPException, Query, Request
from pydantic import BaseModel, Field

from backend.errors import ApplicationError
from backend.services.users import list_admin_users, update_user_access

class UserRoleUpdateRequest(BaseModel):
    uloga_id: int = Field(ge=1, le=3)

class UserStatusUpdateRequest(BaseModel):
    aktivan: bool

def _raise_http_error(error: ApplicationError):
    raise HTTPException(
        status_code=error.status_code,
        detail=error.public_message,
    ) from error

def register_user_routes(app, get_connection, require_admin_access):
    @app.get("/admin/users")
    def get_admin_users(
        request: Request,
        page: int = Query(1, ge=1),
        per_page: int = Query(20, ge=1, le=100),
        search: str = Query("", max_length=200),
        uloga_id: int | None = Query(None, ge=1, le=3),
        aktivan: int | None = Query(None, ge=0, le=1),
    ):
        require_admin_access(request)
        try:
            return list_admin_users(
                get_connection, page, per_page, search, uloga_id, aktivan
            )
        except ApplicationError as error:
            _raise_http_error(error)

    @app.patch("/admin/users/{user_id}/role")
    def update_user_role(
        user_id: int,
        data: UserRoleUpdateRequest,
        request: Request,
    ):
        admin = require_admin_access(request)
        if user_id < 1:
            raise HTTPException(status_code=400, detail="Neispravan korisni\u010dki ID.")
        try:
            update_user_access(
                get_connection, user_id, admin["id"], "uloga_id", data.uloga_id,
                "Ne mo\u017eete promijeniti vlastitu ulogu.",
                "Nije mogu\u0107e ukloniti ulogu posljednjem aktivnom administratoru.",
                "Do\u0161lo je do pogre\u0161ke pri promjeni korisni\u010dke uloge.",
            )
        except ApplicationError as error:
            _raise_http_error(error)
        return {
            "success": True,
            "message": "Korisni\u010dka uloga uspje\u0161no je promijenjena.",
            "user_id": user_id,
            "uloga_id": data.uloga_id,
        }

    @app.patch("/admin/users/{user_id}/status")
    def update_user_status(
        user_id: int,
        data: UserStatusUpdateRequest,
        request: Request,
    ):
        admin = require_admin_access(request)
        if user_id < 1:
            raise HTTPException(status_code=400, detail="Neispravan korisni\u010dki ID.")
        try:
            update_user_access(
                get_connection, user_id, admin["id"], "aktivan", data.aktivan,
                "Ne mo\u017eete deaktivirati vlastiti ra\u010dun.",
                "Nije mogu\u0107e deaktivirati posljednjem aktivnom administratoru.",
                "Do\u0161lo je do pogre\u0161ke pri promjeni statusa ra\u010duna.",
            )
        except ApplicationError as error:
            _raise_http_error(error)
        return {
            "success": True,
            "message": (
                "Korisni\u010dki ra\u010dun uspje\u0161no je aktiviran."
                if data.aktivan
                else "Korisni\u010dki ra\u010dun uspje\u0161no je deaktiviran."
            ),
            "user_id": user_id,
            "aktivan": data.aktivan,
        }

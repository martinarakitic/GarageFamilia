from datetime import datetime
from typing import Literal

from fastapi import HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.db import get_connection
from backend.dependencies import require_admin_access
from backend.errors import ApplicationError
from backend.services import meets as meet_service

MeetStatus = Literal["nacrt", "objavljen", "arhiviran", "otkazan", "zavrsen"]
archive_finished_meets = meet_service.archive_finished_meets

class MeetData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    naziv: str = Field(min_length=3, max_length=150)
    opis: str = Field(min_length=1, max_length=10000)
    mjesto: str = Field(min_length=1, max_length=100)
    adresa: str = Field(min_length=1, max_length=200)
    drzava_id: int = Field(gt=0)
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    pocetak: datetime
    kraj: datetime
    max_vozila: int = Field(ge=1, le=65535)
    status: MeetStatus

    @field_validator("opis")
    @classmethod
    def sanitize_description(cls, value):
        cleaned = meet_service.sanitize_description(value)
        if not cleaned.strip():
            raise ValueError("Opis meeta mora sadr\u017eavati dopu\u0161teni tekst ili HTML sadr\u017eaj.")
        return cleaned

    @field_validator("pocetak", "kraj")
    @classmethod
    def local_datetime(cls, value):
        if value.tzinfo is not None:
            raise ValueError("Unesite lokalno vrijeme Europe/Zagreb bez vremenskog pomaka.")
        return value

    @model_validator(mode="after")
    def valid_interval(self):
        if self.kraj <= self.pocetak:
            raise ValueError("Kraj mora biti nakon po\u010detka meeta.")
        return self

class MeetStatusData(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: MeetStatus

def _http_error(error):
    raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

def register_meet_routes(app, get_connection, require_admin_access):
    @app.get("/meets")
    def public_meets(
        q: str = Query("", max_length=200),
        city: str = Query("", max_length=100),
        upcoming: bool = False,
        limit: int | None = Query(None, ge=1, le=100),
    ):
        try:
            return meet_service.list_meets(
                get_connection, private=False, query=q, city=city,
                upcoming=upcoming, limit=limit,
            )
        except ApplicationError as error:
            _http_error(error)

    @app.get("/admin/meets")
    def admin_meets(
        request: Request,
        q: str = Query("", max_length=200),
        city: str = Query("", max_length=100),
        status: MeetStatus | None = None,
    ):
        require_admin_access(request)
        try:
            return meet_service.list_meets(
                get_connection, private=True, query=q, city=city, status=status,
            )
        except ApplicationError as error:
            _http_error(error)

    @app.post("/admin/meets", status_code=201)
    def create_meet(data: MeetData, request: Request):
        admin = require_admin_access(request)
        try:
            return meet_service.create_meet(get_connection, admin["id"], data)
        except ApplicationError as error:
            _http_error(error)

    @app.put("/admin/meets/{meet_id}")
    def update_meet(meet_id: int, data: MeetData, request: Request):
        require_admin_access(request)
        try:
            return meet_service.update_meet(get_connection, meet_id, data)
        except ApplicationError as error:
            _http_error(error)

    @app.patch("/admin/meets/{meet_id}/status")
    def change_meet_status(meet_id: int, data: MeetStatusData, request: Request):
        require_admin_access(request)
        try:
            return meet_service.change_meet_status(get_connection, meet_id, data.status)
        except ApplicationError as error:
            _http_error(error)

    @app.delete("/admin/meets/{meet_id}", status_code=204)
    def delete_meet(meet_id: int, request: Request):
        require_admin_access(request)
        try:
            meet_service.remove_meet(get_connection, meet_id)
        except ApplicationError as error:
            _http_error(error)
        return Response(status_code=204)

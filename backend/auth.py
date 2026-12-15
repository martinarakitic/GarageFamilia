from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
import secrets

from backend.db import get_connection
from backend.dependencies import get_session_user
from backend.errors import ApplicationError
from backend.services import auth as auth_service

router = APIRouter()

class RegistrationRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")
    ime: str = Field(alias="firstName", min_length=1, max_length=80)
    prezime: str = Field(alias="lastName", min_length=1, max_length=80)
    korisnicko_ime: str = Field(alias="username", min_length=3, max_length=50)
    email: EmailStr = Field(alias="email", max_length=190)
    lozinka: str = Field(alias="password", min_length=8, max_length=128)
    potvrda_lozinke: str = Field(alias="confirmPassword", min_length=8, max_length=128)
    drzava_id: int = Field(gt=0)

    @field_validator("ime", "prezime", "korisnicko_ime", mode="before")
    @classmethod
    def trim_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Polje ne smije biti prazno.")
        return value

    @model_validator(mode="after")
    def matching_passwords(self):
        if self.lozinka != self.potvrda_lozinke:
            raise ValueError("Lozinke se ne podudaraju.")
        return self

class LoginRequest(BaseModel):
    login: str = Field(min_length=1, max_length=190)
    password: str = Field(min_length=1, max_length=128)

class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_new_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def matching_passwords(self):
        if self.new_password != self.confirm_new_password:
            raise ValueError("Nove lozinke se ne podudaraju.")
        return self

class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    korisnicko_ime: str | None = Field(default=None, min_length=3, max_length=50)
    email: EmailStr | None = Field(default=None, max_length=190)
    ime: str | None = Field(default=None, min_length=1, max_length=80)
    prezime: str | None = Field(default=None, min_length=1, max_length=80)
    drzava_id: int | None = Field(default=None, gt=0)
    grad: str | None = None

    @field_validator("korisnicko_ime", "ime", "prezime", mode="before")
    @classmethod
    def trim_text(cls, value):
        return value.strip() if isinstance(value, str) else value

def _call_service(function, *args):
    try:
        return function(*args)
    except ApplicationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

@router.get("/csrf-token")
def get_csrf_token(request: Request):
    token = request.session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        request.session["csrf_token"] = token
    return {"csrf_token": token}

@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_user(user: RegistrationRequest):
    return _call_service(auth_service.register, get_connection, user)

@router.post("/login")
def login_user(user: LoginRequest, request: Request):
    account = _call_service(auth_service.login, get_connection, user)
    request.session.clear()
    request.session["user_id"] = account["id"]
    csrf_token = secrets.token_urlsafe(32)
    request.session["csrf_token"] = csrf_token
    return {"status": "success", "message": "Uspje\u0161na prijava.",
            "csrf_token": csrf_token, "user": account}

@router.get("/me")
def get_current_user(request: Request):
    user_id = request.session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Korisnik nije prijavljen.")
    try:
        return auth_service.current_user(get_connection, user_id)
    except ApplicationError as error:
        if error.status_code == 401:
            request.session.clear()
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

@router.get("/me/profile")
def get_own_profile(request: Request):
    user = get_session_user(request)
    return _call_service(auth_service.profile, get_connection, user["id"])

@router.patch("/me/profile")
def update_own_profile(data: ProfileUpdateRequest, request: Request):
    user = get_session_user(request)
    return _call_service(auth_service.update_profile, get_connection, user["id"],
                         data.model_dump(exclude_unset=True))

@router.post("/logout")
def logout_user(request: Request):
    request.session.clear()
    return {"status": "success", "message": "Uspje\u0161no ste se odjavili."}

@router.post("/change-password")
def change_password(data: PasswordChangeRequest, request: Request):
    user = get_session_user(request)
    response = _call_service(auth_service.change_password, get_connection, user["id"], data)
    request.session.clear()
    return response
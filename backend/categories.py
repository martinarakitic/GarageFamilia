from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import BaseModel, Field, field_validator

from backend.db import get_connection
from backend.dependencies import require_admin_access, require_news_access
from backend.errors import ApplicationError
from backend.services import categories as category_service
from backend.services.slugs import generate_slug

router = APIRouter()

class CategoryNameRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Naziv kategorije mora imati najmanje 2 znaka.")
        if not generate_slug(value):
            raise ValueError("Naziv kategorije nije valjan.")
        return value

class CategoryCreateRequest(CategoryNameRequest):
    pass

class CategoryUpdateRequest(CategoryNameRequest):
    pass

def _http_error(error):
    raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

@router.get("/admin/categories")
def get_admin_categories(
    request: Request,
    page: int | None = Query(default=None, ge=1),
    per_page: int = Query(default=20, ge=1, le=100),
    q: str | None = Query(default=None, max_length=100),
):
    require_news_access(request)
    try:
        return category_service.list_categories(get_connection, q, page, per_page)
    except ApplicationError as error:
        _http_error(error)

@router.post("/admin/categories")
def create_category(category: CategoryCreateRequest, request: Request):
    require_admin_access(request)
    try:
        return category_service.create_category(get_connection, category.name)
    except ApplicationError as error:
        _http_error(error)

@router.put("/admin/categories/{category_id}")
def update_category(
    category: CategoryUpdateRequest,
    request: Request,
    category_id: int = Path(ge=1),
):
    require_admin_access(request)
    try:
        return category_service.update_category(get_connection, category_id, category.name)
    except ApplicationError as error:
        _http_error(error)

@router.delete("/admin/categories/{category_id}")
def delete_category(category_id: int = Path(ge=1), request: Request = ...):
    require_admin_access(request)
    try:
        return category_service.delete_category(get_connection, category_id)
    except ApplicationError as error:
        _http_error(error)
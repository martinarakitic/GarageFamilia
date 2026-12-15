from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import BaseModel, Field, field_validator

from backend.db import get_connection
from backend.dependencies import require_news_access
from backend.errors import ApplicationError
from backend.services import news as news_service

router = APIRouter()

class NewsCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    category_id: int = Field(gt=0)
    summary: str = Field(min_length=1, max_length=500)
    content: str = Field(min_length=1, max_length=50000)
    status: Literal["nacrt", "objavljeno"] = "nacrt"

    @field_validator("title", "summary", mode="before")
    @classmethod
    def clean_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Polje ne mo\u017ee biti prazno.")
        return value

    @field_validator("content")
    @classmethod
    def nonempty_content(cls, value):
        if not value.strip():
            raise ValueError("Sadr\u017eaj novosti ne mo\u017ee biti prazan.")
        return value

class NewsUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    category_id: int | None = Field(default=None, gt=0)
    summary: str | None = Field(default=None, min_length=1, max_length=500)
    content: str | None = Field(default=None, min_length=1, max_length=50000)
    status: Literal["nacrt", "objavljeno", "povuceno"] | None = None

    @field_validator("title", "summary", mode="before")
    @classmethod
    def clean_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Polje ne mo\u017ee biti prazno.")
        return value

    @field_validator("content")
    @classmethod
    def nonempty_content(cls, value):
        if value is not None and not value.strip():
            raise ValueError("Sadr\u017eaj novosti ne mo\u017ee biti prazan.")
        return value

def _call_service(function, *args):
    try:
        return function(*args)
    except ApplicationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.public_message,
        ) from error


@router.get("/news/categories")
def get_public_news_categories():
    return _call_service(news_service.public_categories, get_connection)

@router.get("/news")
def get_public_news(
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=100)] = 12,
    category_id: Annotated[int | None, Query(gt=0)] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
):
    return _call_service(
        news_service.public_news, get_connection, page, per_page, category_id, search
    )

@router.get("/news/{slug}")
def get_public_news_detail(slug: Annotated[str, Path(min_length=1, max_length=220)]):
    return _call_service(news_service.public_news_detail, get_connection, slug)

@router.get("/admin/news")
def get_admin_news(
    request: Request,
    q: Annotated[str | None, Query(max_length=100)] = None,
    status_filter: Literal["nacrt", "objavljeno", "povuceno"] | None = None,
    category_id: Annotated[int | None, Query(gt=0)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=100)] = 20,
):
    user = require_news_access(request)
    return _call_service(
        news_service.admin_news, get_connection, user, q, status_filter,
        category_id, page, per_page,
    )

@router.post("/admin/news", status_code=201)
def create_news(news: NewsCreateRequest, request: Request):
    user = require_news_access(request)
    return _call_service(news_service.create_news, get_connection, user, news)

@router.get("/admin/news/{news_id}")
def get_admin_news_by_id(news_id: Annotated[int, Path(ge=1)], request: Request):
    user = require_news_access(request)
    return _call_service(news_service.get_admin_news, get_connection, user, news_id)

@router.patch("/admin/news/{news_id}")
def update_news(
    news_id: Annotated[int, Path(ge=1)],
    news: NewsUpdateRequest,
    request: Request,
):
    user = require_news_access(request)
    values = news.model_dump(exclude_unset=True)
    return _call_service(news_service.update_news, get_connection, user, news_id, values)

@router.delete("/admin/news/{news_id}")
def delete_news(news_id: Annotated[int, Path(ge=1)], request: Request):
    user = require_news_access(request)
    return _call_service(news_service.delete_news, get_connection, user, news_id)

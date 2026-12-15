from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from backend.db import get_connection
from backend.dependencies import require_news_access
from backend.errors import ApplicationError
from backend.services import images as image_service

router = APIRouter()

def _call_service(function, *args):
    try:
        return function(*args)
    except ApplicationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

async def _call_async_service(function, *args):
    try:
        return await function(*args)
    except ApplicationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

@router.post("/admin/news/{news_id}/image")
async def upload_news_image(
    news_id: int,
    request: Request,
    file: UploadFile = File(...),
    alt_text: str | None = Form(None, max_length=255),
):
    user = require_news_access(request)
    return await _call_async_service(
        image_service.upload_news_image, get_connection, user, news_id, file, alt_text
    )

@router.delete("/admin/news/{news_id}/image")
def delete_news_image(news_id: int, request: Request):
    user = require_news_access(request)
    return _call_service(
        image_service.delete_news_image, get_connection, user, news_id
    )
import logging
import re
from io import BytesIO
from pathlib import Path
import warnings

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from backend.config import (
    MAX_BODY_BYTES, MAX_IMAGE_BYTES, PRODUCTION, UPLOAD_DIR,
)

logger = logging.getLogger(__name__)

def api_error_response(status_code: int, message: str):
    return JSONResponse(
        status_code=status_code,
        content={"status": "error", "error": {"code": status_code, "message": message}, "detail": message},
    )

IMAGE_NAME = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")
FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png"),
           "WEBP": ("image/webp", ".webp")}

def checked_image(contents: bytes, declared_type: str) -> tuple[bytes, str, str]:
    if not contents or len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Slika mora sadržavati podatke i biti manja od 5 MB.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(contents)) as probe:
                image_format = probe.format
                if image_format not in FORMATS or probe.width * probe.height > 16_000_000:
                    raise ValueError("Unsupported image dimensions or format")
                mime, extension = FORMATS[image_format]
                if mime != declared_type:
                    raise ValueError("MIME mismatch")
                probe.verify()
            with Image.open(BytesIO(contents)) as image:
                image.load()
                clean = image.convert("RGB" if image_format == "JPEG" else "RGBA")
                output = BytesIO()
                clean.save(output, format=image_format)
        data = output.getvalue()
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(413, "Obrađena slika je veća od 5 MB.")
        return data, mime, extension
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError,
            Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(400, "Datoteka nije ispravna JPG, PNG ili WEBP slika.") from None

def stored_image_path(value: str) -> Path:
    if not isinstance(value, str) or not re.fullmatch(r"img/[a-f0-9]{32}\.(jpg|png|webp)", value):
        raise HTTPException(400, "Neispravna putanja slike.")
    path = (UPLOAD_DIR / value.removeprefix("img/")).resolve()
    if path.parent != UPLOAD_DIR.resolve():
        raise HTTPException(400, "Neispravna putanja slike.")
    return path

def remove_stored_image(value: str):
    try:
        stored_image_path(value).unlink(missing_ok=True)
    except (OSError, HTTPException):
        logger.exception("Nije moguće ukloniti pohranjenu sliku.")

class ImageFiles(StaticFiles):
    async def get_response(self, path, scope):
        path = path.replace("\\", "/")
        if scope["method"] not in {"GET", "HEAD"}:
            raise HTTPException(405, "Metoda nije dopuštena.")
        if path.startswith("img/"):
            path = path[4:]
        if not IMAGE_NAME.fullmatch(path):
            raise HTTPException(404, "Slika nije pronađena.")
        image_path = stored_image_path("img/" + path)
        if not image_path.is_file():
            raise HTTPException(404, "Slika nije pronađena.")
        mime = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}[image_path.suffix]
        return FileResponse(image_path, media_type=mime,
                            headers={"Content-Security-Policy": "default-src 'none'; sandbox"})

class ProtectedFrontend(StaticFiles):
    async def get_response(self, path, scope):
        normalized = path.replace("\\", "/").casefold()
        if normalized == "admin" or normalized.startswith("admin/"):
            from backend.dependencies import require_admin_access, require_news_access
            access = (require_news_access if normalized in {
                "admin/news.html", "admin/news_editor.html"
            } else require_admin_access)
            await run_in_threadpool(access, Request(scope))
        return await super().get_response(path, scope)

class SecurityMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = False

        async def secure_send(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                headers = list(message.get("headers", []))
                headers += [(b"x-content-type-options", b"nosniff"),
                            (b"x-frame-options", b"DENY"),
                            (b"referrer-policy", b"strict-origin-when-cross-origin"),
                            (b"cache-control", b"no-store"),
                            (b"permissions-policy", b"camera=(), microphone=()")]
                if PRODUCTION:
                    headers.append((b"strict-transport-security", b"max-age=31536000"))
                if not any(k.lower() == b"content-security-policy" for k, _ in headers):
                    headers.append((b"content-security-policy", (
                        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; "
                        "script-src 'self' https://cdn.jsdelivr.net https://unpkg.com; "
                        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com; "
                        "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; "
                        "img-src 'self' data: blob: https:; "
                        "connect-src 'self'; form-action 'self'; frame-src 'self'"
                    ).encode("ascii")))
                message["headers"] = headers
            await send(message)

        if PRODUCTION and scope.get("scheme") != "https":
            return await api_error_response(400, "Za pristup koristite HTTPS vezu.")(scope, receive, secure_send)
        try:
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                body.extend(message.get("body", b""))
                if len(body) > MAX_BODY_BYTES:
                    return await api_error_response(413, "Zahtjev je prevelik.")(scope, receive, secure_send)
                if not message.get("more_body", False):
                    break
            content_type = dict(scope.get("headers", [])).get(b"content-type", b"").split(b";", 1)[0].strip().lower()
            if content_type in {b"application/xml", b"text/xml", b"image/svg+xml"} or content_type.endswith(b"+xml"):
                return await api_error_response(415, "XML sadržaj nije podržan.")(scope, receive, secure_send)
            consumed = False

            async def bounded_receive():
                nonlocal consumed
                if not consumed:
                    consumed = True
                    return {"type": "http.request", "body": bytes(body), "more_body": False}
                return await receive()

            await self.app(scope, bounded_receive, secure_send)
        except Exception:
            logger.exception("Neočekivana pogreška pri obradi zahtjeva.")
            if started:
                raise
            await api_error_response(500, "Došlo je do pogreške. Pokušajte ponovno kasnije.")(scope, receive, secure_send)

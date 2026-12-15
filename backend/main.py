import hmac
import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, HTTPException, Request
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.openapi.docs import get_swagger_ui_html
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.db import get_connection
from backend.security import SecurityMiddleware, ImageFiles, ProtectedFrontend, PRODUCTION
from backend.meet import register_meet_routes, archive_finished_meets
from backend.users import register_user_routes
from backend.dependencies import require_admin_access
from backend.session_manager import SessionManagerMiddleware

from backend.auth import router as auth_router
from backend.news import router as news_router
from backend.categories import router as categories_router
from backend.images import router as images_router
from backend.countries import router as countries_router
from backend.geocoding import router as geocoding_router
from backend.config import BRANDING_DIR, FRONTEND_DIR, UPLOAD_DIR

logger = logging.getLogger(__name__)


def api_error(status_code: int, message: str, headers=None):
    return JSONResponse(
        status_code=status_code,
        content={"status": "error", "error": {"code": status_code, "message": message}, "detail": message},
        headers=headers,
    )
GENERIC_SERVER_ERROR = "Došlo je do pogreške. Pokušajte ponovno kasnije."


def verify_csrf(request: Request):
    unsafe_methods = {"POST", "PUT", "PATCH", "DELETE"}

    if request.method not in unsafe_methods:
        return

    session_token = request.session.get("csrf_token")
    request_token = request.headers.get("X-CSRF-Token")

    if (
        not isinstance(session_token, str)
        or not isinstance(request_token, str)
        or not hmac.compare_digest(
            session_token.encode("utf-8"),
            request_token.encode("utf-8")
        )
    ):
        raise HTTPException(
            status_code=403,
            detail="Sigurnosna provjera nije uspjela. Osvježite stranicu i pokušajte ponovno."
        )

# AUTOMATSKO ARHIVIRANJE MEETOVA
@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = BackgroundScheduler(
        timezone="Europe/Zagreb"
    )
    scheduler.add_job(
        archive_finished_meets,
        trigger="interval",
        minutes=1,
        args=[get_connection],
        id="archive_finished_meets",
        replace_existing=True,
        max_instances=1,
        coalesce=True
    )
    scheduler.start()
    yield
    scheduler.shutdown()

app = FastAPI(
    title="GRGxFAM API",
    description="API za automobilsku zajednicu i car meetove",
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None if PRODUCTION else "/redoc",
    openapi_url=None if PRODUCTION else "/openapi.json",
    dependencies=[Depends(verify_csrf)]
)

if not PRODUCTION:
    @app.get("/docs", include_in_schema=False)
    async def swagger_docs():
        response = get_swagger_ui_html(
            openapi_url=app.openapi_url,
            title=f"{app.title} - Swagger UI",
            swagger_js_url="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js",
            swagger_css_url="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css",
        )
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; "
            "script-src 'self' https://cdn.jsdelivr.net https://unpkg.com "
            "'sha256-QOOQu4W1oxGqd2nbXbxiA1Di6OHQOLQD+o+G9oWL8YY=' "
            "'sha256-P28/j37f0MgfkZ2lTEH5bnnfZ8YlHZ4cHtK+EWL/Qhw='; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; "
            "img-src 'self' data: blob: https:; "
            "connect-src 'self' https://cdn.jsdelivr.net; form-action 'self'; frame-src 'self'"
        )
        return response

# SESIJSKI POSREDNICKI SLOJ
app.add_middleware(SessionManagerMiddleware)


app.add_middleware(SecurityMiddleware)

@app.middleware("http")
async def standard_success_envelope(request: Request, call_next):
    response = await call_next(request)
    if response.status_code == 204 or not response.headers.get("content-type", "").startswith("application/json"):
        return response
    body = b"".join([chunk async for chunk in response.body_iterator])
    try:
        payload = json.loads(body)
    except (ValueError, TypeError):
        headers = {
            key: value for key, value in response.headers.items()
            if key.lower() not in {"content-length", "content-encoding", "transfer-encoding"}
        }
        return Response(content=body, status_code=response.status_code, headers=headers,
                        media_type=response.headers.get("content-type"))
    headers = {
        key: value for key, value in response.headers.items()
        if key.lower() not in {"content-length", "content-encoding", "transfer-encoding"}
    }
    if response.status_code >= 400 or not isinstance(payload, dict):
        return JSONResponse(status_code=response.status_code, content=payload, headers=headers)
    wrapped = {**payload, "status": "success", "data": payload}
    return JSONResponse(status_code=response.status_code, content=wrapped, headers=headers)

@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return api_error(422, "Podaci nisu ispravni. Provjerite obavezna polja, duljinu i format podataka.")

@app.exception_handler(StarletteHTTPException)
async def safe_http_error(request, exc):
    if exc.status_code >= 500:
        logger.error("HTTP posluzitelj vratio je pogresku sa statusom %s.", exc.status_code)
        return api_error(exc.status_code, GENERIC_SERVER_ERROR, exc.headers)
    message = exc.detail if isinstance(exc.detail, str) else "Zahtjev nije valjan."
    return api_error(exc.status_code, message, exc.headers)

@app.exception_handler(Exception)
async def unhandled_error(request, exc):
    logger.exception("Neocekivana pogreska posluzitelja tijekom obrade zahtjeva.")
    return api_error(500, GENERIC_SERVER_ERROR)

# REGISTRACIJA RUTA
app.include_router(auth_router)
app.include_router(news_router)
app.include_router(categories_router)
app.include_router(images_router)
app.include_router(countries_router)
app.include_router(geocoding_router)

# KONFIGURACIJA DIREKTORIJA I POHRANE SLIKA
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads",
    ImageFiles(directory=UPLOAD_DIR),
    name="uploads"
)

# OSNOVNE RUTE
# @app.get("/")
# def home():
#     return {
#         "message": "Welcome to GRGxFAM!",
#         "status": "running",
#     }

from fastapi.responses import RedirectResponse
@app.get("/", include_in_schema=False)
async def root():
    return RedirectResponse(url="/app/", status_code=307)
@app.get("/health")
def health_check():
    return {"status": "healthy"}

# REGISTRACIJA MEET I USER RUTA
register_meet_routes(app, get_connection, require_admin_access)
register_user_routes(app, get_connection, require_admin_access)


app.mount("/img", StaticFiles(directory=BRANDING_DIR), name="branding")
app.mount("/app", ProtectedFrontend(directory=FRONTEND_DIR, html=True), name="frontend")

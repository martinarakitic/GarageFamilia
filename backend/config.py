"""konfiguracija učitava jednom pri pokretanju aplikacije"""

import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent
ENV_FILE = PROJECT_DIR / "file.env"
load_dotenv(dotenv_path=ENV_FILE, override=False)

APP_ENV = os.getenv("APP_ENV", "production").lower()
PRODUCTION = APP_ENV != "development"

DB_HOST = os.getenv("DB_HOST")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_NAME = os.getenv("DB_NAME")
DB_PORT = os.getenv("DB_PORT", "3306")

COOKIE_HTTPS_ONLY = os.getenv("COOKIE_HTTPS_ONLY", "false").lower() == "true"
SESSION_COOKIE = "grgxfam_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 14

UPLOAD_DIR = BACKEND_DIR / "uploads" / "img"
FRONTEND_DIR = PROJECT_DIR / "fronted"
BRANDING_DIR = PROJECT_DIR / "img"
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_BODY_BYTES = 6 * 1024 * 1024

NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org"
NOMINATIM_TIMEOUT_SECONDS = 8
GEOCODING_CACHE_TTL_SECONDS = 24 * 60 * 60
GEOCODING_CACHE_MAX_ENTRIES = 500
GEOCODING_MIN_REQUEST_INTERVAL_SECONDS = 1.0

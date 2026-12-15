import logging

import mysql.connector
from mysql.connector import Error

from backend.config import DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER

logger = logging.getLogger(__name__)

def get_connection():
    settings = {
        "DB_HOST": DB_HOST,
        "DB_USER": DB_USER,
        "DB_PASSWORD": DB_PASSWORD,
        "DB_NAME": DB_NAME,
    }
    missing_settings = [name for name, value in settings.items() if not value]
    if missing_settings:
        logger.error("Nedostaju obavezne postavke baze podataka: %s", ", ".join(missing_settings))
        return None

    try:
        connection = mysql.connector.connect(
            host=DB_HOST,
            user=DB_USER,
            password=DB_PASSWORD,
            database=DB_NAME,
            port=int(DB_PORT),
            connection_timeout=5,
            charset="utf8mb4",
        )
        if connection.is_connected():
            return connection
        connection.close()
    except (Error, ValueError):
        logger.exception("Povezivanje s bazom podataka nije uspjelo.")
    return None

def close_database(cursor, connection):
    for resource, label in ((cursor, "cursor"), (connection, "connection")):
        if resource is None:
            continue
        try:
            resource.close()
        except Exception:
            logger.exception("Zatvaranje baze podataka %s nije uspjelo.", label)

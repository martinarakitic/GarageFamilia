import logging

from mysql.connector import Error

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories.countries import list_countries

logger = logging.getLogger(__name__)


def get_country_options(get_connection):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    try:
        return list_countries(connection)
    except Error as exc:
        logger.exception("Dohvacanje popisa drzava iz baze nije uspjelo.")
        raise ApplicationError(500, "Dohva\u0107anje dr\u017eava nije uspjelo.") from exc
    finally:
        close_database(None, connection)

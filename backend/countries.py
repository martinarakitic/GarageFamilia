from fastapi import APIRouter, HTTPException

from backend.db import get_connection
from backend.errors import ApplicationError
from backend.services.countries import get_country_options

router = APIRouter()

@router.get("/countries")
def get_countries():
    try:
        return {"countries": get_country_options(get_connection)}
    except ApplicationError as error:
        raise HTTPException(
            status_code=error.status_code, detail=error.public_message
        ) from error
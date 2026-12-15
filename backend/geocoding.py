from fastapi import APIRouter, Depends, HTTPException, Query

from backend.dependencies import require_admin_access
from backend.errors import ApplicationError
from backend.services import geocoding as geocoding_service

router = APIRouter(
    prefix="/geocoding",
    tags=["geocoding"],
    dependencies=[Depends(require_admin_access)],
)

def _http_error(error):
    raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

@router.get("/search")
async def search_location(
    q: str = Query(min_length=3, max_length=300),
    countrycodes: str = Query(min_length=2, max_length=2, pattern="^[a-zA-Z]{2}$"),
):
    try:
        return await geocoding_service.search_location(q, countrycodes)
    except ApplicationError as error:
        _http_error(error)

@router.get("/reverse")
async def reverse_location(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
):
    try:
        return await geocoding_service.reverse_location(lat, lon)
    except ApplicationError as error:
        _http_error(error)
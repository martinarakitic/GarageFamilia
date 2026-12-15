import asyncio
import json
import logging
import time
from collections import OrderedDict
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from backend.config import (
    GEOCODING_CACHE_MAX_ENTRIES,
    GEOCODING_CACHE_TTL_SECONDS,
    GEOCODING_MIN_REQUEST_INTERVAL_SECONDS,
    NOMINATIM_BASE_URL,
    NOMINATIM_TIMEOUT_SECONDS,
)
from backend.errors import ApplicationError

logger = logging.getLogger(__name__)
_cache = OrderedDict()
_request_lock = asyncio.Lock()
_last_request_at = 0.0

def _nominatim_get(path, params):
    url = f"{NOMINATIM_BASE_URL}/{path}?{urlencode(params)}"
    request = Request(url, headers={
        "Accept": "application/json",
        "Accept-Language": "hr",
        "User-Agent": "GRGxFML/1.0 (car meet location geocoding)",
    })
    with urlopen(request, timeout=NOMINATIM_TIMEOUT_SECONDS) as response:
        return json.loads(response.read().decode("utf-8"))

def _valid_nominatim_data(path, data):
    if path == "search":
        if not isinstance(data, list):
            return False
        if not data:
            return True
        result = data[0]
        if not isinstance(result, dict):
            return False
        try:
            latitude = float(result["lat"])
            longitude = float(result["lon"])
        except (KeyError, TypeError, ValueError):
            return False
        return (isinstance(result.get("display_name"), str)
                and -90 <= latitude <= 90 and -180 <= longitude <= 180)
    if not isinstance(data, dict) or not isinstance(data.get("address"), dict):
        return False
    fields = ("city", "town", "village", "municipality", "county",
              "country_code", "road", "house_number")
    return (all(field not in data["address"] or isinstance(data["address"][field], str)
                for field in fields)
            and ("name" not in data or isinstance(data["name"], str)))

async def _cached_request(cache_key, path, params):
    global _last_request_at
    now = time.time()
    cached = _cache.get(cache_key)
    if cached and now - cached["stored_at"] < GEOCODING_CACHE_TTL_SECONDS:
        _cache.move_to_end(cache_key)
        return {"data": cached["data"], "cached": True,
                "last_successful_fetch": cached["last_successful_fetch"]}
    if cached:
        del _cache[cache_key]

    async with _request_lock:
        now = time.time()
        cached = _cache.get(cache_key)
        if cached and now - cached["stored_at"] < GEOCODING_CACHE_TTL_SECONDS:
            _cache.move_to_end(cache_key)
            return {"data": cached["data"], "cached": True,
                    "last_successful_fetch": cached["last_successful_fetch"]}
        delay = GEOCODING_MIN_REQUEST_INTERVAL_SECONDS - (time.monotonic() - _last_request_at)
        if delay > 0:
            await asyncio.sleep(delay)
        _last_request_at = time.monotonic()
        try:
            data = await asyncio.to_thread(_nominatim_get, path, params)
        except HTTPError as exc:
            logger.warning("Nominatim je vratio HTTP pogresku %s.", exc.code)
            raise ApplicationError(502, "Servis za lokacije trenuta\u010dno nije dostupan.") from None
        except (URLError, TimeoutError, OSError, UnicodeDecodeError, json.JSONDecodeError):
            logger.warning("Zahtjev prema Nominatimu nije uspio ili je vratio neispravan JSON.")
            raise ApplicationError(502, "Servis za lokacije nije odgovorio ispravnim podacima.") from None
        if not _valid_nominatim_data(path, data):
            raise ApplicationError(502, "Servis za lokacije vratio je odgovor neo\u010dekivanog formata.")
        fetched_at = time.time()
        _cache[cache_key] = {"data": data, "stored_at": fetched_at,
                             "last_successful_fetch": fetched_at}
        _cache.move_to_end(cache_key)
        while len(_cache) > GEOCODING_CACHE_MAX_ENTRIES:
            _cache.popitem(last=False)
        return {"data": data, "cached": False,
                "last_successful_fetch": fetched_at}

async def search_location(query, country_code):
    normalized_query = " ".join(query.split()).casefold()
    country_code = country_code.lower()
    params = {"q": query, "format": "jsonv2", "limit": "1",
              "countrycodes": country_code, "addressdetails": "1"}
    response = await _cached_request(("search", normalized_query, country_code), "search", params)
    return {"results": response["data"], "cached": response["cached"],
            "last_successful_fetch": response["last_successful_fetch"]}

async def reverse_location(latitude, longitude):
    rounded_lat, rounded_lon = round(latitude, 5), round(longitude, 5)
    params = {"lat": str(rounded_lat), "lon": str(rounded_lon),
              "format": "jsonv2", "addressdetails": "1"}
    response = await _cached_request(("reverse", rounded_lat, rounded_lon), "reverse", params)
    return {"result": response["data"], "cached": response["cached"],
            "last_successful_fetch": response["last_successful_fetch"]}

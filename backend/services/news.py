import logging
import re

import nh3
from mysql.connector import Error, IntegrityError

from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import news as news_repository
from backend.services.slugs import generate_slug

logger = logging.getLogger(__name__)
ALLOWED_TAGS = {"p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "a", "hr", "pre", "code"}
ALLOWED_ATTRIBUTES = {"a": {"href", "title", "target"}}
ALLOWED_URL_SCHEMES = {"https", "http", "mailto"}

def clean_html(content):
    return nh3.clean(content, tags=ALLOWED_TAGS, attributes=ALLOWED_ATTRIBUTES,
                     url_schemes=ALLOWED_URL_SCHEMES, link_rel="noopener noreferrer")

def _sanitize_content(content):
    cleaned = clean_html(content)
    if not re.sub(r"<[^>]*>", "", cleaned).strip():
        raise ApplicationError(400, "Sadr\u017eaj novosti ne mo\u017ee biti prazan.")
    return cleaned

def _sanitize_rows(rows):
    for row in rows:
        if row.get("sadrzaj"):
            row["sadrzaj"] = clean_html(row["sadrzaj"])
    return rows

def _unique_slug(cursor, title, exclude_id=None):
    base_slug = generate_slug(title)
    if not base_slug:
        raise ApplicationError(400, "Nije mogu\u0107e generirati slug iz naslova.")
    slug = base_slug
    counter = 2
    while news_repository.slug_exists(cursor, slug, exclude_id):
        slug = f"{base_slug}-{counter}"
        counter += 1
    return slug

def _with_database(get_connection, operation, *, write=False, error_message="Rad s novostima nije uspio."):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        result = operation(cursor)
        if write:
            connection.commit()
        return result
    except ApplicationError:
        if write:
            connection.rollback()
        raise
    except IntegrityError as exc:
        if write:
            connection.rollback()
        raise ApplicationError(409, "Novost s istim slugom ve\u0107 postoji.") from exc
    except Error as exc:
        if write:
            connection.rollback()
        logger.exception("Operacija baze podataka za vijesti nije uspjela.")
        raise ApplicationError(500, error_message) from exc
    finally:
        close_database(cursor, connection)

def public_categories(get_connection):
    return _with_database(get_connection, lambda cursor: {
        "status": "success",
        "categories": news_repository.list_public_categories(cursor),
    }, error_message="Dohva\u0107anje kategorija nije uspjelo.")

def public_news(get_connection, page, per_page, category_id, search):
    def operation(cursor):
        search_value = search.strip() if search else None
        offset = (page - 1) * per_page
        total, items = news_repository.list_public_news(
            cursor, category_id, search_value, per_page, offset
        )
        items = _sanitize_rows(items)
        return {"status": "success", "page": page, "per_page": per_page,
                "total": total, "total_pages": (total + per_page - 1) // per_page,
                "news": items}
    return _with_database(get_connection, operation,
                          error_message="Dohva\u0107anje javnih novosti nije uspjelo.")

def public_news_detail(get_connection, slug):
    def operation(cursor):
        item = news_repository.get_public_news_by_slug(cursor, slug)
        if item is None:
            raise ApplicationError(404, "Novost nije prona\u0111ena.")
        return {"status": "success", "news": _sanitize_rows([item])[0]}
    return _with_database(get_connection, operation,
                          error_message="Dohva\u0107anje novosti nije uspjelo.")

def admin_news(get_connection, user, query, status, category_id, page, per_page):
    def operation(cursor):
        offset = (page - 1) * per_page
        total, items = news_repository.list_admin_news(
            cursor, user, query.strip() if query and query.strip() else None,
            status, category_id, per_page, offset,
        )
        return {"status": "success", "page": page, "per_page": per_page,
                "total": total, "total_pages": (total + per_page - 1) // per_page,
                "news": items}
    return _with_database(get_connection, operation,
                          error_message="Dohva\u0107anje novosti nije uspjelo.")

def create_news(get_connection, user, request_data):
    if user["uloga"] == "urednik" and request_data.status != "nacrt":
        raise ApplicationError(403, "Urednik mo\u017ee kreirati samo novosti u statusu nacrta.")
    content = _sanitize_content(request_data.content)
    def operation(cursor):
        if not news_repository.get_category(cursor, request_data.category_id):
            raise ApplicationError(404, "Odabrana kategorija ne postoji.")
        slug = _unique_slug(cursor, request_data.title)
        if slug is None:
            raise ApplicationError(400, "Nije mogu\u0107e generirati slug iz naslova.")
        news_id = news_repository.create_news(cursor, request_data, user["id"], content, slug)
        return {"status": "success", "message": "Novost je uspje\u0161no kreirana.",
                "news": {"id": news_id, "title": request_data.title, "slug": slug,
                         "category_id": request_data.category_id,
                         "author_id": user["id"], "status": request_data.status}}
    return _with_database(get_connection, operation, write=True,
                          error_message="Spremanje novosti nije uspjelo.")

def get_admin_news(get_connection, user, news_id):
    def operation(cursor):
        item = news_repository.get_admin_news_by_id(cursor, news_id)
        if not item:
            raise ApplicationError(404, "Novost ne postoji.")
        if user["uloga"] == "urednik" and item["author_id"] != user["id"]:
            raise ApplicationError(403, "Nemate ovlasti za pregled ove novosti.")
        item["content"] = clean_html(item.get("content") or "")
        return {"status": "success", "news": item}
    return _with_database(get_connection, operation,
                          error_message="Dohva\u0107anje novosti nije uspjelo.")

def update_news(get_connection, user, news_id, values):
    values = {key: value for key, value in values.items() if value is not None}
    if user["uloga"] == "urednik" and "status" in values:
        raise ApplicationError(403, "Nemate ovlasti za promjenu statusa novosti.")
    if not values:
        raise ApplicationError(400, "Niste poslali nijedno polje za a\u017euriranje.")
    if "content" in values:
        values["content"] = _sanitize_content(values["content"])

    def operation(cursor):
        existing = news_repository.get_news_for_update(cursor, news_id)
        if not existing:
            raise ApplicationError(404, "Novost ne postoji.")
        if user["uloga"] == "urednik" and existing["autor_id"] != user["id"]:
            raise ApplicationError(403, "Nemate ovlasti za ure\u0111ivanje ove novosti.")
        if "category_id" in values and not news_repository.get_category(cursor, values["category_id"]):
            raise ApplicationError(404, "Odabrana kategorija ne postoji.")
        assignments, params = [], []
        slug = existing["slug"]
        if "category_id" in values:
            assignments.append("kategorija_id = %s"); params.append(values["category_id"])
        if "title" in values:
            slug = _unique_slug(cursor, values["title"], news_id)
            if slug is None:
                raise ApplicationError(400, "Nije mogu\u0107e generirati slug iz naslova.")
            assignments.extend(["naslov = %s", "slug = %s"])
            params.extend([values["title"], slug])
        for key, column in (("summary", "sazetak"), ("content", "sadrzaj")):
            if key in values:
                assignments.append(f"{column} = %s"); params.append(values[key])
        if "status" in values:
            next_status = values["status"]
            if next_status == "nacrt":
                assignments.append("objavljeno_u = NULL")
            elif next_status == "objavljeno" and (existing["status"] != "objavljeno" or existing["objavljeno_u"] is None):
                assignments.append("objavljeno_u = CURRENT_TIMESTAMP")
            assignments.append("status = %s"); params.append(next_status)
        if assignments:
            news_repository.update_news_fields(cursor, news_id, assignments, params)
        return {"status": "success", "message": "Novost je uspje\u0161no a\u017eurirana.",
                "news": {"id": news_id, "title": values.get("title", existing["naslov"]),
                         "slug": slug, "category_id": values.get("category_id", existing["kategorija_id"]),
                         "author_id": existing["autor_id"], "status": values.get("status", existing["status"])} }
    return _with_database(get_connection, operation, write=True,
                          error_message="A\u017euriranje novosti nije uspjelo.")

def delete_news(get_connection, user, news_id):
    if user["uloga"] != "administrator":
        raise ApplicationError(403, "Nemate ovlasti za trajno brisanje novosti.")
    def operation(cursor):
        item = news_repository.get_news_title(cursor, news_id)
        if not item:
            raise ApplicationError(404, "Novost ne postoji.")
        news_repository.delete_news(cursor, news_id)
        return {"status": "success", "message": "Novost je trajno obrisana.",
                "deleted_news": {"id": news_id, "title": item["naslov"]}}
    return _with_database(get_connection, operation, write=True,
                          error_message="Brisanje novosti nije uspjelo.")

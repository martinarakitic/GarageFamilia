import logging
import uuid

from mysql.connector import Error

from backend.config import MAX_IMAGE_BYTES, UPLOAD_DIR
from backend.db import close_database
from backend.errors import ApplicationError
from backend.repositories import images as image_repository
from backend.security import checked_image, remove_stored_image

logger = logging.getLogger(__name__)

def _cleanup_file(path):
    if path and path.exists():
        path.unlink(missing_ok=True)

async def upload_news_image(get_connection, user, news_id, file, alt_text):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    cursor = None
    saved_path = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        news = image_repository.get_news_image_info(cursor, news_id)
        if not news:
            raise ApplicationError(404, "Novost ne postoji.")
        if user["uloga"] == "urednik" and news["autor_id"] != user["id"]:
            raise ApplicationError(403, "Nemate ovlasti za izmjenu ove novosti.")

        old_image = image_repository.get_image(cursor, news["slika_id"]) if news["slika_id"] else None
        allowed_types = {"image/jpeg", "image/png", "image/webp"}
        if file.content_type not in allowed_types:
            raise ApplicationError(400, "Dozvoljeni formati su JPG, PNG i WEBP.")
        contents = await file.read(MAX_IMAGE_BYTES + 1)
        if len(contents) > MAX_IMAGE_BYTES:
            raise ApplicationError(413, "Slika ne smije biti ve\u0107a od 5 MB.")
        if not contents:
            raise ApplicationError(400, "Datoteka je prazna.")
        contents, verified_mime, extension = checked_image(contents, file.content_type)
        original_name = (file.filename or "slika").replace("\\", "/").split("/")[-1][:255]
        filename = f"{uuid.uuid4().hex}{extension}"
        saved_path = UPLOAD_DIR / filename
        saved_path.write_bytes(contents)
        relative_path = f"img/{filename}"
        image_id = image_repository.insert_image(
            cursor, relative_path, original_name, verified_mime,
            len(contents), alt_text, user["id"]
        )
        image_repository.link_image_to_news(cursor, image_id, news_id)
        if old_image:
            image_repository.delete_image_record(cursor, old_image["id"])
        connection.commit()
        if old_image:
            remove_stored_image(old_image["putanja"])
        return {"status": "success", "message": "Slika je uspje\u0161no u\u010ditana.",
                "image": {"id": image_id, "path": relative_path,
                          "url": f"/uploads/{relative_path}",
                          "original_name": original_name, "mime_type": verified_mime,
                          "size_bytes": len(contents), "alt_text": alt_text}}
    except ApplicationError:
        connection.rollback()
        _cleanup_file(saved_path)
        raise
    except Error as exc:
        connection.rollback()
        _cleanup_file(saved_path)
        logger.exception("Spremanje podataka o slici vijesti u bazu nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri spremanju slike.") from exc
    except OSError as exc:
        connection.rollback()
        _cleanup_file(saved_path)
        logger.exception("Rad s datotekom pri ucitavanju slike vijesti nije uspio.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri spremanju slike.") from exc
    finally:
        close_database(cursor, connection)
        await file.close()

def delete_news_image(get_connection, user, news_id):
    connection = get_connection()
    if connection is None:
        raise ApplicationError(503, "Nije mogu\u0107e povezivanje s bazom podataka.")
    cursor = None
    image_path = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        news = image_repository.get_news_with_image(cursor, news_id)
        if not news:
            raise ApplicationError(404, "Novost ne postoji.")
        if user["uloga"] == "urednik" and news["autor_id"] != user["id"]:
            raise ApplicationError(403, "Nemate ovlasti za izmjenu ove novosti.")
        if news["slika_id"] is None:
            raise ApplicationError(404, "Novost nema povezanu sliku.")
        image_path = news["putanja"]
        image_repository.unlink_image_from_news(cursor, news_id)
        image_repository.delete_image_record(cursor, news["slika_id"])
        connection.commit()
        if image_path:
            remove_stored_image(image_path)
        return {"status": "success", "message": "Slika je uspje\u0161no uklonjena."}
    except ApplicationError:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("Brisanje podataka o slici vijesti iz baze nije uspjelo.")
        raise ApplicationError(500, "Do\u0161lo je do pogre\u0161ke pri uklanjanju slike.") from exc
    finally:
        close_database(cursor, connection)

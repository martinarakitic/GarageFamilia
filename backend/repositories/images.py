def get_news_image_info(cursor, news_id):
    cursor.execute(
        "SELECT id, autor_id, slika_id FROM vijesti WHERE id = %s",
        (news_id,),
    )
    return cursor.fetchone()

def get_image(cursor, image_id):
    cursor.execute("SELECT id, putanja FROM slike WHERE id = %s", (image_id,))
    return cursor.fetchone()

def insert_image(cursor, path, original_name, mime_type, size, alt_text, user_id):
    cursor.execute(
        """INSERT INTO slike
           (putanja, originalni_naziv, mime_tip, velicina_bytes, alt_tekst, ucitao_id)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (path, original_name, mime_type, size, alt_text, user_id),
    )
    return cursor.lastrowid

def link_image_to_news(cursor, image_id, news_id):
    cursor.execute("UPDATE vijesti SET slika_id = %s WHERE id = %s", (image_id, news_id))

def delete_image_record(cursor, image_id):
    cursor.execute("DELETE FROM slike WHERE id = %s", (image_id,))

def get_news_with_image(cursor, news_id):
    cursor.execute(
        """SELECT v.id, v.autor_id, v.slika_id, s.putanja
           FROM vijesti v LEFT JOIN slike s ON v.slika_id = s.id
           WHERE v.id = %s""",
        (news_id,),
    )
    return cursor.fetchone()

def unlink_image_from_news(cursor, news_id):
    cursor.execute("UPDATE vijesti SET slika_id = NULL WHERE id = %s", (news_id,))
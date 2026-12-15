def list_categories(cursor, search_term, page, per_page):
    clause = "WHERE naziv LIKE %s" if search_term else ""
    params = (f"%{search_term}%",) if search_term else ()
    cursor.execute(f"SELECT COUNT(*) AS total FROM kategorije {clause}", params)
    total = cursor.fetchone()["total"]
    sql = f"SELECT id, naziv, slug, opis FROM kategorije {clause} ORDER BY naziv ASC"
    if page is not None:
        sql += " LIMIT %s OFFSET %s"
        params += (per_page, (page - 1) * per_page)
    cursor.execute(sql, params)
    return total, cursor.fetchall()

def find_by_name_or_slug(cursor, name, slug):
    cursor.execute(
        "SELECT id FROM kategorije WHERE naziv = %s OR slug = %s",
        (name, slug),
    )
    return cursor.fetchone()

def insert_category(cursor, name, slug):
    cursor.execute(
        "INSERT INTO kategorije (naziv, slug) VALUES (%s, %s)",
        (name, slug),
    )
    return cursor.lastrowid

def category_exists(cursor, category_id):
    cursor.execute("SELECT id FROM kategorije WHERE id = %s", (category_id,))
    return cursor.fetchone() is not None

def slug_conflict(cursor, name, slug, category_id):
    cursor.execute(
        """SELECT id FROM kategorije
           WHERE (naziv = %s OR slug = %s) AND id <> %s""",
        (name, slug, category_id),
    )
    return cursor.fetchone() is not None

def rename_category(cursor, category_id, name, slug):
    cursor.execute(
        "UPDATE kategorije SET naziv = %s, slug = %s WHERE id = %s",
        (name, slug, category_id),
    )

def get_category_for_update(cursor, category_id):
    cursor.execute(
        "SELECT id, naziv FROM kategorije WHERE id = %s FOR UPDATE",
        (category_id,),
    )
    return cursor.fetchone()

def count_category_news(cursor, category_id):
    cursor.execute(
        "SELECT COUNT(*) AS total FROM vijesti WHERE kategorija_id = %s",
        (category_id,),
    )
    return cursor.fetchone()["total"]

def delete_category(cursor, category_id):
    cursor.execute("DELETE FROM kategorije WHERE id = %s", (category_id,))
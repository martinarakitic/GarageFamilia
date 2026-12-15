def list_public_categories(cursor):
    cursor.execute("SELECT id, naziv FROM kategorije ORDER BY naziv ASC")
    return cursor.fetchall()

def list_public_news(cursor, category_id, search, per_page, offset):
    conditions = ["v.status = 'objavljeno'"]
    params = []
    if search:
        conditions.append("(v.naslov LIKE %s OR v.sadrzaj LIKE %s)")
        params.extend([f"%{search}%"] * 2)
    if category_id is not None:
        conditions.append("v.kategorija_id = %s")
        params.append(category_id)
    where = "WHERE " + " AND ".join(conditions)
    cursor.execute(f"SELECT COUNT(*) AS total FROM vijesti v {where}", tuple(params))
    total = cursor.fetchone()["total"]
    cursor.execute(
        f"""SELECT v.id, v.naslov, v.slug, v.sazetak, v.sadrzaj,
                   v.objavljeno_u, kat.naziv AS kategorija,
                   k.korisnicko_ime AS autor, s.putanja AS slika_putanja,
                   s.alt_tekst AS slika_alt
            FROM vijesti v
            JOIN kategorije kat ON v.kategorija_id = kat.id
            JOIN korisnici k ON v.autor_id = k.id
            LEFT JOIN slike s ON v.slika_id = s.id
            {where}
            ORDER BY v.objavljeno_u DESC, v.id DESC
            LIMIT %s OFFSET %s""",
        tuple(params + [per_page, offset]),
    )
    return total, cursor.fetchall()

def get_public_news_by_slug(cursor, slug):
    cursor.execute(
        """SELECT v.id, v.naslov, v.slug, v.sazetak, v.sadrzaj,
                  v.objavljeno_u, kat.naziv AS kategorija,
                  k.korisnicko_ime AS autor, s.putanja AS slika_putanja,
                  s.alt_tekst AS slika_alt
           FROM vijesti v
           JOIN kategorije kat ON v.kategorija_id = kat.id
           JOIN korisnici k ON v.autor_id = k.id
           LEFT JOIN slike s ON v.slika_id = s.id
           WHERE v.slug = %s AND v.status = 'objavljeno' LIMIT 1""",
        (slug,),
    )
    return cursor.fetchone()

def list_admin_news(cursor, user, query, status, category_id, per_page, offset):
    conditions = []
    params = []
    if user["uloga"] == "urednik":
        conditions.append("v.autor_id = %s")
        params.append(user["id"])
    if query:
        conditions.append("(v.naslov LIKE %s OR v.sazetak LIKE %s)")
        params.extend([f"%{query}%"] * 2)
    if status:
        conditions.append("v.status = %s")
        params.append(status)
    if category_id is not None:
        conditions.append("v.kategorija_id = %s")
        params.append(category_id)
    where = "WHERE " + " AND ".join(conditions) if conditions else ""
    cursor.execute(f"SELECT COUNT(*) AS total FROM vijesti v {where}", tuple(params))
    total = cursor.fetchone()["total"]
    cursor.execute(
        f"""SELECT v.id, v.naslov, v.slug, v.sazetak, v.status,
                   v.objavljeno_u, v.kreirano, v.azurirano, v.autor_id,
                   v.kategorija_id, kat.naziv AS kategorija,
                   k.korisnicko_ime AS autor, v.slika_id,
                   s.putanja AS slika_putanja
            FROM vijesti v
            JOIN kategorije kat ON v.kategorija_id = kat.id
            JOIN korisnici k ON v.autor_id = k.id
            LEFT JOIN slike s ON v.slika_id = s.id
            {where}
            ORDER BY v.kreirano DESC LIMIT %s OFFSET %s""",
        tuple(params + [per_page, offset]),
    )
    return total, cursor.fetchall()

def get_category(cursor, category_id):
    cursor.execute("SELECT id FROM kategorije WHERE id = %s", (category_id,))
    return cursor.fetchone()

def slug_exists(cursor, slug, exclude_id=None):
    if exclude_id is None:
        cursor.execute("SELECT id FROM vijesti WHERE slug = %s", (slug,))
    else:
        cursor.execute(
            "SELECT id FROM vijesti WHERE slug = %s AND id <> %s",
            (slug, exclude_id),
        )
    return cursor.fetchone() is not None

def create_news(cursor, news, user_id, sanitized_content, slug):
    cursor.execute(
        """INSERT INTO vijesti
           (kategorija_id, autor_id, naslov, slug, sazetak, sadrzaj, status, objavljeno_u)
           VALUES (%s, %s, %s, %s, %s, %s, %s,
                   IF(%s = 'objavljeno', CURRENT_TIMESTAMP, NULL))""",
        (news.category_id, user_id, news.title, slug, news.summary,
         sanitized_content, news.status, news.status),
    )
    return cursor.lastrowid

def get_admin_news_by_id(cursor, news_id):
    cursor.execute(
        """SELECT v.id, v.kategorija_id AS category_id,
                  v.autor_id AS author_id, v.slika_id AS image_id,
                  v.naslov AS title, v.slug, v.sazetak AS summary,
                  v.sadrzaj AS content, v.status,
                  v.objavljeno_u AS published_at, v.kreirano AS created_at,
                  v.azurirano AS updated_at, kat.naziv AS category,
                  k.korisnicko_ime AS author, s.putanja AS image_path
           FROM vijesti v
           JOIN kategorije kat ON v.kategorija_id = kat.id
           JOIN korisnici k ON v.autor_id = k.id
           LEFT JOIN slike s ON v.slika_id = s.id
           WHERE v.id = %s""",
        (news_id,),
    )
    return cursor.fetchone()

def get_news_for_update(cursor, news_id):
    cursor.execute(
        """SELECT id, autor_id, naslov, slug, kategorija_id, status, objavljeno_u
           FROM vijesti WHERE id = %s""",
        (news_id,),
    )
    return cursor.fetchone()

def update_news_fields(cursor, news_id, assignments, params):
    cursor.execute(
        f"UPDATE vijesti SET {', '.join(assignments)} WHERE id = %s",
        tuple(params) + (news_id,),
    )

def get_news_title(cursor, news_id):
    cursor.execute("SELECT id, naslov FROM vijesti WHERE id = %s", (news_id,))
    return cursor.fetchone()

def delete_news(cursor, news_id):
    cursor.execute("DELETE FROM vijesti WHERE id = %s", (news_id,))
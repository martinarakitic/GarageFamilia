from datetime import datetime
from zoneinfo import ZoneInfo

def archive_finished(cursor, now):
    cursor.execute(
        """SELECT id
           FROM meetovi
           WHERE status = 'objavljen' AND kraj <= %s
           ORDER BY kraj, id
           LIMIT 100
           FOR UPDATE SKIP LOCKED""",
        (now,),
    )
    meet_ids = [row[0] for row in cursor.fetchall()]
    if not meet_ids:
        return 0
    placeholders = ", ".join(["%s"] * len(meet_ids))
    cursor.execute(
        f"UPDATE meetovi SET status = 'arhiviran' "
        f"WHERE status = 'objavljen' AND id IN ({placeholders})",
        tuple(meet_ids),
    )
    return cursor.rowcount

def list_meets(cursor, private, query, city, status, upcoming, limit, now):
    conditions = []
    params = []
    if not private:
        conditions.append("m.status = 'objavljen'")
    elif status:
        conditions.append("m.status = %s")
        params.append(status)

    def like(value):
        escaped = value.replace('!', '!!').replace('%', '!%').replace('_', '!_')
        return f"%{escaped}%"

    for word in query.split():
        conditions.append("""(m.naziv LIKE %s ESCAPE '!' OR m.opis LIKE %s ESCAPE '!'
                            OR m.mjesto LIKE %s ESCAPE '!' OR m.adresa LIKE %s ESCAPE '!')""")
        params.extend([like(word)] * 4)
    if city.strip():
        conditions.append("m.mjesto LIKE %s ESCAPE '!'")
        params.append(like(city.strip()))
    if upcoming:
        conditions.append("m.pocetak >= %s")
        params.append(now)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    creator_fields = ", CONCAT_WS(' ', k.ime, k.prezime) AS kreirao_ime" if private else ""
    creator_join = " LEFT JOIN korisnici k ON k.id = m.kreirao_korisnik_id" if private else ""
    sql = f"""SELECT m.id, m.naziv, m.opis, m.mjesto, m.adresa, m.drzava_id,
                     d.naziv AS drzava, m.latitude, m.longitude, m.pocetak,
                     m.kraj, m.azurirano, m.max_vozila, m.status {creator_fields}
              FROM meetovi m JOIN drzave d ON d.id = m.drzava_id {creator_join}
              {where} ORDER BY m.pocetak ASC, m.id ASC"""
    if limit is not None:
        sql += " LIMIT %s"
        params.append(limit)
    cursor.execute(sql, tuple(params))
    meets = cursor.fetchall()
    city_clause = " WHERE status = 'objavljen'" if not private else ""
    cursor.execute("SELECT DISTINCT mjesto FROM meetovi" + city_clause + " ORDER BY mjesto")
    cities = [row["mjesto"] for row in cursor.fetchall()]
    return meets, cities

def insert_meet(cursor, admin_id, slug, values):
    columns = list(values)
    sql = ("INSERT INTO meetovi (kreirao_korisnik_id, slug, " + ", ".join(columns)
           + ") VALUES (" + ", ".join(["%s"] * (len(columns) + 2)) + ")")
    cursor.execute(sql, (admin_id, slug, *values.values()))
    return cursor.lastrowid

def get_for_update(cursor, meet_id):
    cursor.execute("SELECT id FROM meetovi WHERE id = %s FOR UPDATE", (meet_id,))
    return cursor.fetchone()

def update_meet(cursor, meet_id, values):
    cursor.execute(
        "UPDATE meetovi SET " + ", ".join(f"{key} = %s" for key in values) + " WHERE id = %s",
        (*values.values(), meet_id),
    )

def set_meet_status(cursor, meet_id, status):
    cursor.execute("UPDATE meetovi SET status = %s WHERE id = %s", (status, meet_id))

def delete_meet(cursor, meet_id):
    cursor.execute("DELETE FROM meetovi WHERE id = %s", (meet_id,))
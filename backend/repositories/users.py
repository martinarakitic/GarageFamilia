def list_users(cursor, page, per_page, search, role_id, active):
    conditions = []
    params = []
    if search:
        conditions.append("""
            (k.korisnicko_ime LIKE %s OR k.email LIKE %s
             OR k.ime LIKE %s OR k.prezime LIKE %s)
        """)
        params.extend([f"%{search}%"] * 4)
    if role_id is not None:
        conditions.append("k.uloga_id = %s")
        params.append(role_id)
    if active is not None:
        conditions.append("k.aktivan = %s")
        params.append(active)
    where_clause = "WHERE " + " AND ".join(conditions) if conditions else ""
    filter_params = tuple(params)

    cursor.execute(
        f"SELECT COUNT(*) AS total FROM korisnici k {where_clause}",
        filter_params
    )
    total = cursor.fetchone()["total"]
    cursor.execute(
        f"""
        SELECT k.id, k.korisnicko_ime, k.email, k.ime, k.prezime,
               d.naziv AS drzava, k.uloga_id, u.naziv AS uloga,
               k.aktivan, k.zadnja_prijava, k.kreirano
        FROM korisnici k
        LEFT JOIN drzave d ON k.drzava_id = d.id
        JOIN uloge u ON k.uloga_id = u.id
        {where_clause}
        ORDER BY k.kreirano DESC
        LIMIT %s OFFSET %s
        """,
        filter_params + (per_page, (page - 1) * per_page)
    )
    return cursor.fetchall(), total

def get_user_for_update(cursor, user_id):
    cursor.execute(
        "SELECT id, uloga_id, aktivan FROM korisnici WHERE id = %s FOR UPDATE",
        (user_id,)
    )
    return cursor.fetchone()

def get_active_admins_for_update(cursor):
    cursor.execute(
        "SELECT id FROM korisnici WHERE uloga_id = 3 AND aktivan = 1 FOR UPDATE"
    )
    return cursor.fetchall()

def update_access_field(cursor, user_id, field, value):
    if field not in {"uloga_id", "aktivan"}:
        raise ValueError("Unsupported user access field")
    cursor.execute(
        f"UPDATE korisnici SET {field} = %s WHERE id = %s",
        (value, user_id)
    )
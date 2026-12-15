def country_exists(cursor, country_id):
    cursor.execute("SELECT id FROM drzave WHERE id = %s", (country_id,))
    return cursor.fetchone() is not None

def account_exists(cursor, username, email):
    cursor.execute(
        "SELECT id FROM korisnici WHERE korisnicko_ime = %s OR email = %s",
        (username, email),
    )
    return cursor.fetchone() is not None

def create_account(cursor, user, password_hash):
    cursor.execute(
        """
        INSERT INTO korisnici
            (uloga_id, korisnicko_ime, email, lozinka_hash,
             ime, prezime, drzava_id)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        """,
        (1, user.korisnicko_ime, user.email, password_hash,
         user.ime, user.prezime, user.drzava_id),
    )

def find_login_account(cursor, login):
    cursor.execute(
        """
        SELECT k.id, k.korisnicko_ime, k.email, k.lozinka_hash,
               k.aktivan, u.naziv AS uloga
        FROM korisnici k JOIN uloge u ON k.uloga_id = u.id
        WHERE k.email = %s OR k.korisnicko_ime = %s
        LIMIT 1
        """,
        (login, login),
    )
    return cursor.fetchone()

def update_password_hash(cursor, user_id, password_hash):
    cursor.execute(
        "UPDATE korisnici SET lozinka_hash = %s WHERE id = %s",
        (password_hash, user_id),
    )

def record_login(cursor, user_id):
    cursor.execute(
        "UPDATE korisnici SET zadnja_prijava = NOW() WHERE id = %s",
        (user_id,),
    )

def find_user(cursor, user_id):
    cursor.execute(
        """
        SELECT k.id, k.korisnicko_ime, k.email, k.aktivan,
               u.naziv AS uloga
        FROM korisnici k JOIN uloge u ON k.uloga_id = u.id
        WHERE k.id = %s
        """,
        (user_id,),
    )
    return cursor.fetchone()

def find_session_user(cursor, user_id):
    cursor.execute(
        """SELECT k.id, k.korisnicko_ime, k.aktivan, u.naziv AS uloga
           FROM korisnici k JOIN uloge u ON k.uloga_id = u.id
           WHERE k.id = %s""",
        (user_id,),
    )
    return cursor.fetchone()

def find_password_hash(cursor, user_id):
    cursor.execute("SELECT lozinka_hash FROM korisnici WHERE id = %s", (user_id,))
    return cursor.fetchone()

def update_password_and_revoke_sessions(cursor, user_id, password_hash):
    cursor.execute(
        "UPDATE korisnici SET lozinka_hash = %s WHERE id = %s",
        (password_hash, user_id),
    )
    cursor.execute(
        "DELETE FROM sesije WHERE user_id = %s",
        (user_id,),
    )

def get_profile(cursor, user_id):
    cursor.execute(
        """SELECT korisnicko_ime, email, ime, prezime, drzava_id
           FROM korisnici WHERE id = %s AND aktivan = 1""",
        (user_id,),
    )
    return cursor.fetchone()

def update_profile(cursor, user_id, updates):
    columns = {
        "korisnicko_ime": "korisnicko_ime",
        "email": "email",
        "ime": "ime",
        "prezime": "prezime",
        "drzava_id": "drzava_id",
    }
    assignments = [f"{columns[key]} = %s" for key in updates]
    values = [str(value) if key == "email" and value is not None else value
              for key, value in updates.items()]
    values.append(user_id)
    cursor.execute(
        f"UPDATE korisnici SET {', '.join(assignments)} WHERE id = %s AND aktivan = 1",
        tuple(values),
    )
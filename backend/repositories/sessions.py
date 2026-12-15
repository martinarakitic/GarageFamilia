def load_session(cursor, session_hash):
    cursor.execute(
        """
        SELECT session_data FROM sesije
        WHERE session_hash = %s AND istjece > UTC_TIMESTAMP()
        LIMIT 1
        """,
        (session_hash,),
    )
    return cursor.fetchone()

def touch_session(cursor, session_hash):
    cursor.execute(
        """
        UPDATE sesije SET zadnja_aktivnost = UTC_TIMESTAMP()
        WHERE session_hash = %s AND istjece > UTC_TIMESTAMP()
        """,
        (session_hash,),
    )

def delete_session(cursor, session_hash):
    cursor.execute("DELETE FROM sesije WHERE session_hash = %s", (session_hash,))

def create_session(cursor, session_hash, user_id, serialized_data):
    cursor.execute(
        """
        INSERT INTO sesije
            (session_hash, user_id, session_data, kreirano, zadnja_aktivnost, istjece)
        VALUES (%s, %s, %s, UTC_TIMESTAMP(), UTC_TIMESTAMP(),
                DATE_ADD(UTC_TIMESTAMP(), INTERVAL 14 DAY))
        """,
        (session_hash, user_id, serialized_data),
    )
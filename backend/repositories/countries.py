from backend.db import close_database

def list_countries(connection):
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True, prepared=True)
        cursor.execute("SELECT id, kod, naziv FROM drzave ORDER BY naziv ASC")
        return cursor.fetchall()
    finally:
        close_database(cursor, None)
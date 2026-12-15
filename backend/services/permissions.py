from backend.errors import ApplicationError

def require_news_role(user):
    if user["uloga"] not in {"urednik", "administrator"}:
        raise ApplicationError(403, "Nemate ovlasti za upravljanje novostima.")
    return user

def require_admin_role(user):
    if user["uloga"] != "administrator":
        raise ApplicationError(403, "Nemate ovlasti za ovu radnju.")
    return user

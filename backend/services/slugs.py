import re
import unicodedata

def generate_slug(title: str) -> str:
    if not isinstance(title, str):
        raise TypeError("Title must be text.")
    normalized = unicodedata.normalize("NFKD", title.strip().lower())
    normalized = normalized.replace("đ", "d")
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
import re

SCRIPT_RANGES = [
    ("hi", re.compile(r"[\u0900-\u097F]")),  # Devanagari (Hindi)
    ("te", re.compile(r"[\u0C00-\u0C7F]")),  # Telugu
    ("ta", re.compile(r"[\u0B80-\u0BFF]")),  # Tamil
    ("ml", re.compile(r"[\u0D00-\u0D7F]")),  # Malayalam
    ("kn", re.compile(r"[\u0C80-\u0CFF]")),  # Kannada
    ("ko", re.compile(r"[\uAC00-\uD7AF]")),  # Korean Hangul
    ("ja", re.compile(r"[\u3040-\u30FF\u4E00-\u9FFF]")),  # Japanese
]

ROMANIZED_HINTS = [
    ("hi-Latn", re.compile(r"\b(gaya|gayi|nahi|bahut|mein|bhai|yaar|qatil|maut|zinda)\b", re.I)),
    ("te-Latn", re.compile(r"\b(chala|bagundi|ledu|ayyindi|chanipoyadu|chivarlo|asalu|emo)\b", re.I)),
    ("ta-Latn", re.compile(r"\b(padam|sema|nalla|sethutan|mudivil|enna|iruku|illa)\b", re.I)),
    ("ml-Latn", re.compile(r"\b(padam|adipoli|marichu|avasanam|kidu|aanu|illa)\b", re.I)),
    ("es", re.compile(r"\b(pelicula|temporada|muere|capitulo|desenlace|excelente|sin spoilers)\b", re.I)),
    ("fr", re.compile(r"\b(saison|meurt|bande-annonce|sans spoilers|incroyable)\b", re.I)),
]


def detect_language(text: str) -> str:
    """Detect Indic, East Asian, European, or Romanized code-mixed languages."""
    if not text or not text.strip():
        return "unknown"

    for code, pattern in SCRIPT_RANGES:
        if pattern.search(text):
            return code

    for code, pattern in ROMANIZED_HINTS:
        if pattern.search(text):
            return code

    if re.search(r"[A-Za-z]", text):
        return "en"
    return "other"

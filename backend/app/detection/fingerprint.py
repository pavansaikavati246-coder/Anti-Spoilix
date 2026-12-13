import hashlib
import re

WHITESPACE_RE = re.compile(r"\s+")


def compute_fingerprint(text: str) -> str:
    normalized = WHITESPACE_RE.sub(" ", text.strip().lower())
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:32]

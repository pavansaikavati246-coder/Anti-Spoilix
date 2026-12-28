import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple


MOVIE_CONTEXT_CUES = {
    "movie", "film", "cinema", "teaser", "trailer", "poster", "review",
    "box office", "director", "actor", "actress", "cast", "release",
    "climax", "ending", "twist", "post credit", "post-credits", "cameo",
    "spoiler", "ott", "theatre", "theater", "first look", "glimpse",
    "song", "bgm", "ost", "soundtrack", "season", "episode", "series",
    "anime", "chapter", "promo", "announcement", "character", "hero",
    "villain", "sequel", "prequel", "part 2", "re-release", "blockbuster",
}


def normalize_for_match(text: str) -> str:
    """Fold Unicode accents/diacritics and normalize whitespace for multilingual matching."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    cleaned = re.sub(r"[^\w\s\u0900-\u0DFF]", " ", stripped.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def fold_transliteration(text: str) -> str:
    """Normalize common phonetic transliteration variations across Indian/English spellings."""
    s = normalize_for_match(text)
    s = re.sub(r"(.)\1+", r"\1", s)  # collapse double letters: baahubali -> bahubali, kalkii -> kalki
    s = s.replace("ph", "f").replace("bh", "b").replace("th", "t").replace("dh", "d")
    s = s.replace("kh", "k").replace("gh", "g").replace("sh", "s").replace("ee", "i").replace("oo", "u")
    return s


def _has_movie_context_cue(normalized_text: str, raw_text: str) -> bool:
    if "#" in (raw_text or ""):
        return True
    return any(cue in normalized_text for cue in MOVIE_CONTEXT_CUES)


def _match_term_in_text(term: str, norm_text: str, folded_text: str, raw_text: str) -> bool:
    norm_term = normalize_for_match(term)
    if not norm_term:
        return False

    is_ascii = norm_term.isascii()
    is_short_single = len(norm_term) <= 4 and " " not in norm_term

    # Exact word-boundary match for ASCII or substring for Indic/CJK scripts
    if is_ascii:
        pattern = rf"(?<![a-z0-9]){re.escape(norm_term)}(?![a-z0-9])"
        exact_hit = bool(re.search(pattern, norm_text))
    else:
        exact_hit = norm_term in norm_text

    if exact_hit:
        if is_short_single:
            return _has_movie_context_cue(norm_text, raw_text)
        return True

    # Transliterated / spelling-variation fallback for >= 5 chars
    folded_term = fold_transliteration(term)
    if len(folded_term) >= 5 and is_ascii:
        pattern_folded = rf"(?<![a-z0-9]){re.escape(folded_term)}(?![a-z0-9])"
        if re.search(pattern_folded, folded_text):
            return True

    return False


def _scan_movie_record(
    movie: Dict[str, Any],
    norm_text: str,
    folded_text: str,
    raw_text: str,
) -> Optional[Tuple[str, str, float]]:
    candidates: List[Tuple[str, str, float]] = []

    title = str(movie.get("title") or "").strip()
    if title:
        candidates.append((title, "title", 0.96))

    orig = str(movie.get("original_title") or "").strip()
    if orig:
        candidates.append((orig, "original_title", 0.95))

    field_map = [
        ("alternative_titles", "alternative_title", 0.92),
        ("regional_titles", "regional_title", 0.94),
        ("transliterated_titles", "transliteration", 0.90),
        ("spelling_variations", "spelling_variation", 0.89),
        ("movie_aliases", "alias", 0.88),
        ("character_names", "character_name", 0.84),
    ]
    for field, match_type, score in field_map:
        for val in movie.get(field) or []:
            term = str(val or "").strip()
            if term:
                candidates.append((term, match_type, score))

    for term, match_type, score in candidates:
        if _match_term_in_text(term, norm_text, folded_text, raw_text):
            # Character name alone gets boosted or gated if non-unique short token
            if match_type == "character_name" and len(normalize_for_match(term)) < 6:
                if not _has_movie_context_cue(norm_text, raw_text):
                    continue
            return term, match_type, score
    return None


def identify_movie_in_text(
    raw_text: str,
    global_movies: List[Dict[str, Any]],
    personal_movies: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Identify whether text references a globally or personally protected movie."""
    norm_text = normalize_for_match(raw_text)
    folded_text = fold_transliteration(raw_text)

    if not norm_text:
        return {
            "matched": False,
            "movie_id": None,
            "movie_title": None,
            "matched_term": None,
            "match_type": "none",
            "source": "none",
            "confidence": 0.0,
            "global_movie": None,
            "personal_movie": None,
        }

    matched_global = None
    g_hit = None
    for gm in global_movies:
        if gm.get("is_archived") or not gm.get("is_active", True):
            continue
        hit = _scan_movie_record(gm, norm_text, folded_text, raw_text)
        if hit:
            matched_global = gm
            g_hit = hit
            break

    matched_personal = None
    p_hit = None
    for pm in personal_movies:
        if not pm.get("is_active", True):
            continue
        hit = _scan_movie_record(pm, norm_text, folded_text, raw_text)
        if hit:
            matched_personal = pm
            p_hit = hit
            break

    if not matched_global and not matched_personal:
        return {
            "matched": False,
            "movie_id": None,
            "movie_title": None,
            "matched_term": None,
            "match_type": "none",
            "source": "none",
            "confidence": 0.0,
            "global_movie": None,
            "personal_movie": None,
        }

    if matched_global and matched_personal:
        source = "both"
    elif matched_global:
        source = "global"
    else:
        source = "personal"

    if matched_global is not None and g_hit is not None:
        best_hit = g_hit
        best_movie = matched_global
    else:
        assert matched_personal is not None and p_hit is not None
        best_hit = p_hit
        best_movie = matched_personal

    return {
        "matched": True,
        "movie_id": str(best_movie.get("id") or ""),
        "movie_title": best_movie.get("title"),
        "matched_term": best_hit[0],
        "match_type": best_hit[1],
        "source": source,
        "confidence": best_hit[2],
        "global_movie": matched_global,
        "personal_movie": matched_personal,
    }

import re
from typing import Any, Dict, List, Optional, Tuple

SEASON_EP_RE = re.compile(
    r"(?:\b(?:s(?:eason)?\s*(\d{1,2})\s*(?:e(?:p(?:isode)?)?\s*(\d{1,3}))?|ep(?:isode)?\s*(\d{1,3}))\b|"
    r"(?:सीजन|సీజన్|சீசன்|സീസൺ)\s*(\d{1,2})(?:\s*(?:एपिसोड|ఎపిசోడ్|எபிசோட்|എപ്പിസോഡ്)\s*(\d{1,3}))?)",
    re.IGNORECASE,
)

PROPER_NOUN_RE = re.compile(r"\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b")

NON_ENTITY_CAPITALIZED = {
    "The", "This", "That", "When", "After", "Before", "Honestly", "Spoiler",
    "Spoilers", "Season", "Episode", "Chapter", "Finale", "Movie", "Show",
    "Series", "Anime", "Watch", "Watching", "Just", "Really", "Warning",
    "Actually", "Finally", "Everyone", "Nobody", "Someone", "Ending",
}


def extract_season_episode(text: str) -> Tuple[Optional[int], Optional[int]]:
    match = SEASON_EP_RE.search(text or "")
    if not match:
        return None, None
    s_raw = match.group(1) or match.group(4)
    e_raw = match.group(2) or match.group(3) or match.group(5)
    return (int(s_raw) if s_raw else None), (int(e_raw) if e_raw else None)


def extract_entities(text: str) -> List[str]:
    if not text:
        return []
    entities: List[str] = []
    seen: set[str] = set()
    for match in PROPER_NOUN_RE.finditer(text):
        candidate = match.group(1).strip()
        if candidate in NON_ENTITY_CAPITALIZED or len(candidate) < 3:
            continue
        key = candidate.lower()
        if key not in seen:
            seen.add(key)
            entities.append(candidate)
    return entities[:12]


def analyze_entity_density(text: str) -> Dict[str, Any]:
    entities = extract_entities(text)
    season, episode = extract_season_episode(text)
    return {
        "entities": entities,
        "entity_count": len(entities),
        "season_ref": season,
        "episode_ref": episode,
    }

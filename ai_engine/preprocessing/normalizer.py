import re
from typing import List

from ai_engine.preprocessing.cleaner import clean_text
from ai_engine.preprocessing.tokenizer import tokenize

_LEMMA_IRREGULARS = {
    "died": "die",
    "dying": "die",
    "dies": "die",
    "killed": "kill",
    "killing": "kill",
    "kills": "kill",
    "murdered": "murder",
    "betrayed": "betray",
    "betraying": "betray",
    "betrays": "betray",
    "revealed": "reveal",
    "revealing": "reveal",
    "reveals": "reveal",
    "sacrificed": "sacrifice",
    "survived": "survive",
    "escaped": "escape",
    "was": "be",
    "were": "be",
    "turns": "turn",
    "turned": "turn",
    "ended": "end",
    "ending": "end",
}


def simple_lemmatize(token: str) -> str:
    if token in _LEMMA_IRREGULARS:
        return _LEMMA_IRREGULARS[token]
    if len(token) > 4 and token.endswith("ing"):
        return token[:-3]
    if len(token) > 3 and token.endswith("ed"):
        return token[:-2]
    if len(token) > 3 and token.endswith("s") and not token.endswith("ss"):
        return token[:-1]
    return token


def normalize_for_model(raw_text: str) -> str:
    cleaned = clean_text(raw_text)
    tokens: List[str] = tokenize(cleaned, remove_stopwords=False)
    lemmas = [simple_lemmatize(t) for t in tokens]
    # Keep normalized season/episode markers intact
    normalized = " ".join(lemmas)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized

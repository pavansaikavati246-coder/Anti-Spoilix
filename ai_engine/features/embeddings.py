from typing import List
import numpy as np

from ai_engine.nlp.narrative_features import extract_narrative_features

FEATURE_KEYS = [
    "death_cues",
    "ending_cues",
    "twist_cues",
    "identity_cues",
    "non_spoiler_cues",
    "hypothetical_cues",
    "has_season_ep_ref",
    "exclamation_ratio",
]


def extract_dense_narrative_matrix(texts: List[str]) -> np.ndarray:
    """Convert raw texts into dense narrative/contextual feature vectors."""
    rows = []
    for text in texts:
        feats = extract_narrative_features(text)
        rows.append([feats[k] for k in FEATURE_KEYS])
    return np.asarray(rows, dtype=np.float64)

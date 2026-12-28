from typing import Any, Dict, List

from ai_engine.nlp.entity_extraction import analyze_entity_density
from ai_engine.nlp.narrative_features import extract_narrative_features
from ai_engine.preprocessing.sentence_processor import split_sentences


def analyze_context(text: str, context_title: str | None = None) -> Dict[str, Any]:
    """Analyze multi-sentence narrative context and entity references."""
    sentences: List[str] = split_sentences(text)
    entity_info = analyze_entity_density(text)
    entities: List[str] = list(entity_info.get("entities") or [])
    narrative = extract_narrative_features(text)

    if context_title and context_title.strip():
        title_clean = context_title.strip()
        if title_clean not in entities:
            entities = [title_clean, *entities][:12]
        entity_info["entities"] = entities

    # Surrounding sentence escalation: if multiple sentences carry narrative cues
    sentence_cue_hits = sum(
        1
        for s in sentences
        if any(
            v > 0
            for k, v in extract_narrative_features(s).items()
            if k in {"death_cues", "ending_cues", "twist_cues", "identity_cues"}
        )
    )

    return {
        "sentence_count": len(sentences),
        "cue_sentence_count": sentence_cue_hits,
        "entities": entity_info["entities"],
        "season_ref": entity_info["season_ref"],
        "episode_ref": entity_info["episode_ref"],
        "narrative_features": narrative,
    }

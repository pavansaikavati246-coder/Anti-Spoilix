from typing import Dict

from ai_engine.nlp.narrative_features import extract_narrative_features


def infer_narrative_category(text: str, is_spoiler: bool) -> str:
    """Determine specific spoiler narrative category from linguistic/semantic evidence."""
    if not is_spoiler:
        return "none"
    feats: Dict[str, float] = extract_narrative_features(text)
    if feats["death_cues"] > 0:
        return "character_death"
    if feats["identity_cues"] > 0:
        return "identity_revelation"
    if feats["ending_cues"] > 0:
        return "ending_revelation"
    if feats["twist_cues"] > 0:
        return "plot_twist"
    if feats["has_season_ep_ref"] > 0:
        return "episode_revelation"
    return "plot_twist"

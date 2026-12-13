def resolve_severity(
    predicted_label: str,
    spoiler_probability: float,
    narrative_features: dict[str, float],
) -> str:
    """Refine severity among non_spoiler, potential_spoiler, and major_spoiler."""
    if predicted_label == "non_spoiler":
        return "non_spoiler"
    if predicted_label == "major_spoiler":
        return "major_spoiler"
    if (
        narrative_features.get("death_cues", 0.0) > 0
        or narrative_features.get("identity_cues", 0.0) > 0
        or spoiler_probability >= 0.85
    ):
        return "major_spoiler"
    return "potential_spoiler"

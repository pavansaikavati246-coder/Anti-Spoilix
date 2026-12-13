SENSITIVITY_THRESHOLDS = {
    "low": {"major_spoiler": 0.78, "potential_spoiler": 1.10},  # low ignores potential_spoiler unless keyword match
    "medium": {"major_spoiler": 0.55, "potential_spoiler": 0.68},
    "high": {"major_spoiler": 0.40, "potential_spoiler": 0.50},
}


def meets_sensitivity_threshold(sensitivity: str, severity: str, confidence: float) -> bool:
    if severity == "non_spoiler":
        return False
    thresholds = SENSITIVITY_THRESHOLDS.get(sensitivity, SENSITIVITY_THRESHOLDS["medium"])
    min_conf = thresholds.get(severity, 0.65)
    return confidence >= min_conf

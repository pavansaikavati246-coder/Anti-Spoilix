import re
from typing import Any, Dict, List, Optional

from app.protection.progress_evaluator import is_ahead_of_progress, match_tracked_content
from app.protection.sensitivity_manager import meets_sensitivity_threshold


def _find_custom_keyword_match(text: str, custom_keywords: List[Dict[str, Any]]) -> Optional[str]:
    lowered = text.lower()
    for rule in custom_keywords:
        kw = str(rule.get("keyword", "")).strip()
        if not kw:
            continue
        if rule.get("is_regex"):
            try:
                if re.search(kw, text, re.IGNORECASE):
                    return kw
            except re.error:
                continue
        elif kw.lower() in lowered:
            return kw
    return None


def _get_domain_mode(domain: str, website_rules: List[Dict[str, Any]]) -> str:
    d_lower = domain.lower().strip()
    for rule in website_rules:
        rule_dom = str(rule.get("domain", "")).lower().strip()
        if rule_dom and (d_lower == rule_dom or d_lower.endswith(f".{rule_dom}")):
            return str(rule.get("mode", "protect"))
    return "protect"


def evaluate_protection_policy(
    text: str,
    domain: str,
    ml_prediction: Dict[str, Any],
    user_context: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Combine ML spoiler classification with user progress, sensitivity, website, and keyword rules.
    Returns structured action decision (`allow` or `blur`) with transparent reasoning.
    """
    rules = user_context.get("rules", {})
    if not rules.get("enabled", True):
        return {"action": "allow", "reason": "protection_disabled", "matched_title": None}

    site_mode = _get_domain_mode(domain, user_context.get("protected_websites", []))
    if site_mode == "allowlist":
        return {"action": "allow", "reason": "site_allowlisted", "matched_title": None}

    # Custom user keywords always protect if protection is active on this site
    matched_kw = _find_custom_keyword_match(text, user_context.get("custom_keywords", []))
    if matched_kw:
        return {
            "action": "blur" if rules.get("auto_blur", True) else "hide",
            "reason": f"custom_keyword:{matched_kw}",
            "matched_title": matched_kw,
        }

    is_spoiler = bool(ml_prediction.get("is_spoiler", False))
    severity = str(ml_prediction.get("severity", "non_spoiler"))
    confidence = float(ml_prediction.get("confidence", 0.0))
    entities = list(ml_prediction.get("entities", []))
    season_ref = ml_prediction.get("season_ref")
    episode_ref = ml_prediction.get("episode_ref")

    if not is_spoiler or severity == "non_spoiler":
        return {"action": "allow", "reason": "non_spoiler_discussion", "matched_title": None}

    sensitivity = "high" if site_mode == "strict" else str(rules.get("sensitivity", "medium"))
    matched_entry = match_tracked_content(
        text=text,
        entities=entities,
        user_watchlist_context=user_context.get("watchlist", []),
    )

    if matched_entry is not None:
        ahead, progress_reason = is_ahead_of_progress(
            entry=matched_entry,
            season_ref=season_ref,
            episode_ref=episode_ref,
            strict_rewatch_mode=bool(rules.get("strict_rewatch_mode", False)),
        )
        if not ahead:
            return {
                "action": "allow",
                "reason": progress_reason,
                "matched_title": matched_entry.get("title"),
            }
        # Tracked unfinished title: protect at sensitivity threshold (or always for major spoilers >= 0.45)
        if meets_sensitivity_threshold(sensitivity, severity, confidence) or (
            severity == "major_spoiler" and confidence >= 0.45
        ):
            return {
                "action": "blur" if rules.get("auto_blur", True) else "hide",
                "reason": progress_reason,
                "matched_title": matched_entry.get("title"),
            }
        return {
            "action": "allow",
            "reason": "below_sensitivity_threshold",
            "matched_title": matched_entry.get("title"),
        }

    # Not matched to a tracked watchlist title
    if not rules.get("protect_untracked_spoilers", True):
        return {"action": "allow", "reason": "untracked_title_allowed", "matched_title": None}

    if meets_sensitivity_threshold(sensitivity, severity, confidence):
        return {
            "action": "blur" if rules.get("auto_blur", True) else "hide",
            "reason": "untracked_spoiler_detected",
            "matched_title": entities[0] if entities else None,
        }

    return {"action": "allow", "reason": "below_sensitivity_threshold", "matched_title": None}

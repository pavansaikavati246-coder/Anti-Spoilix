import re
from typing import Any, Dict, List, Optional

from app.protection.movie_identifier import MOVIE_CONTEXT_CUES, identify_movie_in_text, normalize_for_match
from app.protection.progress_evaluator import is_ahead_of_progress, match_tracked_content
from app.protection.sensitivity_manager import meets_sensitivity_threshold


def map_four_tier_severity(ml_severity: str, confidence: float) -> str:
    """Map model output (non/potential/major) + confidence to 4-tier severity."""
    if ml_severity == "non_spoiler" or confidence < 0.35:
        return "no_spoiler"
    if ml_severity == "major_spoiler":
        return "critical_spoiler" if confidence >= 0.85 else "heavy_spoiler"
    return "heavy_spoiler" if confidence >= 0.78 else "mild_spoiler"


def _is_relevant_movie_content(text: str) -> bool:
    """Detect promotional/review/trailer/discussion cues for Complete Movie Protection mode."""
    norm = normalize_for_match(text)
    if any(cue in norm for cue in MOVIE_CONTEXT_CUES):
        return True
    return "#" in (text or "") or "http" in norm or len(norm.split()) >= 4


def resolve_platform_key(domain: str, global_platforms: List[Dict[str, Any]]) -> str:
    clean = (domain or "").lower().lstrip("www.")
    for gp in global_platforms:
        for d in gp.get("domains") or []:
            d_clean = str(d).lower().lstrip("www.")
            if clean == d_clean or clean.endswith("." + d_clean):
                return str(gp["platform_key"])
    return clean or "web"


def resolve_two_way_policy(
    text: str,
    domain: str,
    ml_prediction: Dict[str, Any],
    context: Dict[str, Any],
) -> Dict[str, Any]:
    """Centralized Policy Resolution Engine implementing strict Two-Way Global + Personal precedence."""
    global_settings = context.get("global_settings") or {}
    global_movies = context.get("global_movies") or []
    global_platforms = context.get("global_platforms") or []
    global_websites = context.get("global_websites") or []

    personal_movies = context.get("personal_movies") or []
    personal_platform_prefs = context.get("personal_platform_prefs") or []
    personal_website_prefs = context.get("personal_website_prefs") or []
    rules = context.get("rules") or {}

    global_version = int(global_settings.get("global_version") or 1)
    global_enabled = bool(global_settings.get("global_spoiler_detection", True))
    mandatory_global_movies = bool(global_settings.get("mandatory_enforce_global_movies", True))
    mandatory_complete_mode = bool(global_settings.get("mandatory_enforce_complete_mode", False))
    mandatory_block_sites = bool(global_settings.get("mandatory_block_configured_sites", False))
    default_mode = str(global_settings.get("default_protection_mode") or "spoiler_only")

    personal_enabled = bool(rules.get("enabled", context.get("enabled", True)))
    personal_sensitivity = str(rules.get("sensitivity") or context.get("sensitivity") or global_settings.get("default_severity_level") or "medium")
    personal_default_mode = str(rules.get("default_movie_mode") or context.get("default_movie_mode") or default_mode)
    personal_warning_enabled = bool(rules.get("warning_enabled", context.get("warning_enabled", global_settings.get("default_warning_enabled", True))))
    auto_blur = bool(rules.get("auto_blur", context.get("auto_blur", True)))

    ml_sev = str(ml_prediction.get("severity") or "non_spoiler")
    ml_conf = float(ml_prediction.get("confidence") or 0.0)
    four_tier = map_four_tier_severity(ml_sev, ml_conf)

    # 1. Global Platform Availability Check (Highest Precedence)
    platform_key = resolve_platform_key(domain, global_platforms)
    gp_row = next((p for p in global_platforms if p.get("platform_key") == platform_key), None)
    global_platform_enabled = bool(gp_row.get("is_globally_enabled", True)) if gp_row else True
    global_platform_mandatory = bool(gp_row.get("is_mandatory", False)) if gp_row else False

    pp_row = next((p for p in personal_platform_prefs if p.get("platform_key") == platform_key), None)
    # RULE 6 & 7: Globally disabled platform cannot become enabled via personal prefs
    personal_platform_enabled = False if not global_platform_enabled else (bool(pp_row.get("is_enabled", True)) if pp_row else True)

    if not global_platform_enabled:
        return {
            "platform": platform_key,
            "global_platform_enabled": False,
            "personal_platform_enabled": False,
            "website_blocked": False,
            "movie_id": None,
            "movie_title": None,
            "global_movie_protected": False,
            "personal_movie_protected": False,
            "protection_mode": default_mode,
            "severity": "no_spoiler",
            "effective_protection": False,
            "policy_source": "disabled_platform",
            "action": "allow",
            "mandatory_locked": True,
            "global_version": global_version,
            "reason": "platform_globally_disabled",
        }

    # Check configured Global + Personal Website Rules
    clean_domain = (domain or "").lower().lstrip("www.")
    gw_row = next(
        (
            w for w in global_websites
            if w.get("is_active", True)
            and not w.get("is_archived", False)
            and (str(w.get("domain", "")).lower().lstrip("www.") in clean_domain)
        ),
        None,
    )
    pw_row = next(
        (w for w in personal_website_prefs if str(w.get("domain", "")).lower().lstrip("www.") in clean_domain),
        None,
    )

    website_level_block = False
    if gw_row:
        scope = str(gw_row.get("protection_scope") or "movie_based")
        if scope in {"website_block", "both"}:
            if (mandatory_block_sites or gw_row.get("is_mandatory")) and gw_row.get("default_blocking_enabled"):
                website_level_block = True
            elif pw_row is not None:
                website_level_block = bool(pw_row.get("website_level_block", False) or pw_row.get("mode") == "block")
            else:
                website_level_block = bool(gw_row.get("default_blocking_enabled", False))
    elif pw_row and (pw_row.get("website_level_block") or pw_row.get("mode") == "block"):
        website_level_block = True

    if website_level_block:
        locked = bool(gw_row and (gw_row.get("is_mandatory") or mandatory_block_sites))
        return {
            "platform": platform_key,
            "global_platform_enabled": True,
            "personal_platform_enabled": personal_platform_enabled,
            "website_blocked": True,
            "movie_id": None,
            "movie_title": None,
            "global_movie_protected": False,
            "personal_movie_protected": False,
            "protection_mode": default_mode,
            "severity": "critical_spoiler",
            "effective_protection": True,
            "policy_source": "mandatory_global" if locked else "website_block",
            "action": "block_site",
            "mandatory_locked": locked,
            "global_version": global_version,
            "reason": "configured_website_level_block",
        }

    # Movie Identification across Global + Personal Movie Blacklists
    movie_match = identify_movie_in_text(text, global_movies, personal_movies)
    gm = movie_match.get("global_movie")
    pm = movie_match.get("personal_movie")
    global_movie_protected = bool(gm is not None)
    personal_movie_protected = bool(pm is not None)

    mandatory_locked = bool(
        (gm and (gm.get("is_mandatory") or mandatory_global_movies))
        or mandatory_complete_mode
        or global_platform_mandatory
    )

    if mandatory_complete_mode:
        effective_mode = "complete_movie_protection"
    elif gm and (gm.get("is_mandatory") or not pm):
        effective_mode = str(gm.get("protection_mode") or default_mode)
    elif pm:
        effective_mode = str(pm.get("protection_mode") or personal_default_mode)
    else:
        effective_mode = personal_default_mode

    if not personal_platform_enabled and not (mandatory_locked and global_movie_protected):
        return {
            "platform": platform_key,
            "global_platform_enabled": True,
            "personal_platform_enabled": False,
            "website_blocked": False,
            "movie_id": movie_match.get("movie_id"),
            "movie_title": movie_match.get("movie_title"),
            "global_movie_protected": global_movie_protected,
            "personal_movie_protected": personal_movie_protected,
            "protection_mode": effective_mode,
            "severity": four_tier,
            "effective_protection": False,
            "policy_source": "personal",
            "action": "allow",
            "mandatory_locked": False,
            "global_version": global_version,
            "reason": "personal_platform_disabled",
        }

    if (not personal_enabled or not global_enabled) and not (mandatory_locked and global_movie_protected):
        return {
            "platform": platform_key,
            "global_platform_enabled": True,
            "personal_platform_enabled": personal_platform_enabled,
            "website_blocked": False,
            "movie_id": movie_match.get("movie_id"),
            "movie_title": movie_match.get("movie_title"),
            "global_movie_protected": global_movie_protected,
            "personal_movie_protected": personal_movie_protected,
            "protection_mode": effective_mode,
            "severity": four_tier,
            "effective_protection": False,
            "policy_source": "none",
            "action": "allow",
            "mandatory_locked": False,
            "global_version": global_version,
            "reason": "protection_disabled",
        }

    if movie_match["matched"]:
        source: str = (
            "mandatory_global"
            if (gm and (gm.get("is_mandatory") or mandatory_global_movies))
            else ("global" if global_movie_protected else "personal")
        )
        if effective_mode == "complete_movie_protection":
            if _is_relevant_movie_content(text):
                action = "hide" if (four_tier in {"heavy_spoiler", "critical_spoiler"} or mandatory_locked) else ("blur" if auto_blur else "warn")
                return {
                    "platform": platform_key,
                    "global_platform_enabled": True,
                    "personal_platform_enabled": personal_platform_enabled,
                    "website_blocked": False,
                    "movie_id": movie_match["movie_id"],
                    "movie_title": movie_match["movie_title"],
                    "global_movie_protected": global_movie_protected,
                    "personal_movie_protected": personal_movie_protected,
                    "protection_mode": "complete_movie_protection",
                    "severity": "heavy_spoiler" if four_tier in {"no_spoiler", "mild_spoiler"} else four_tier,
                    "effective_protection": True,
                    "policy_source": source,
                    "action": action,
                    "mandatory_locked": mandatory_locked,
                    "global_version": global_version,
                    "reason": f"complete_movie_protection:{movie_match['match_type']}",
                }
        else:
            if four_tier != "no_spoiler" and (ml_conf >= 0.48 or meets_sensitivity_threshold(personal_sensitivity, ml_sev, ml_conf)):
                action = "blur" if auto_blur else ("warn" if personal_warning_enabled else "hide")
                return {
                    "platform": platform_key,
                    "global_platform_enabled": True,
                    "personal_platform_enabled": personal_platform_enabled,
                    "website_blocked": False,
                    "movie_id": movie_match["movie_id"],
                    "movie_title": movie_match["movie_title"],
                    "global_movie_protected": global_movie_protected,
                    "personal_movie_protected": personal_movie_protected,
                    "protection_mode": "spoiler_only",
                    "severity": four_tier,
                    "effective_protection": True,
                    "policy_source": source,
                    "action": action,
                    "mandatory_locked": mandatory_locked,
                    "global_version": global_version,
                    "reason": f"spoiler_only:{movie_match['match_type']}",
                }

    legacy = evaluate_protection_policy(
        text=text,
        domain=domain,
        ml_prediction=ml_prediction,
        user_context={
            **context,
            "rules": rules or {
                "enabled": personal_enabled,
                "sensitivity": personal_sensitivity,
                "auto_blur": auto_blur,
                "protect_untracked_spoilers": True,
            },
        },
    )
    legacy_action = legacy.get("action", "allow")
    return {
        "platform": platform_key,
        "global_platform_enabled": True,
        "personal_platform_enabled": personal_platform_enabled,
        "website_blocked": False,
        "movie_id": None,
        "movie_title": legacy.get("matched_title"),
        "global_movie_protected": False,
        "personal_movie_protected": bool(legacy.get("matched_title")),
        "protection_mode": effective_mode,
        "severity": four_tier if legacy_action != "allow" else "no_spoiler",
        "effective_protection": legacy_action != "allow",
        "policy_source": "ai_ml" if legacy_action != "allow" else "none",
        "action": legacy_action,
        "mandatory_locked": False,
        "global_version": global_version,
        "reason": str(legacy.get("reason") or "allowed"),
    }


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

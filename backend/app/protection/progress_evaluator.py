from typing import Any, Dict, List, Optional, Tuple


def match_tracked_content(
    text: str,
    entities: List[str],
    user_watchlist_context: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Identify if the snippet references a title or character keyword from the user's watchlist."""
    lowered = text.lower()
    entity_lowers = {e.lower() for e in entities}

    for entry in user_watchlist_context:
        title = str(entry.get("title", "")).strip()
        if not title:
            continue
        title_l = title.lower()
        if title_l in lowered or title_l in entity_lowers:
            return entry

        for kw in entry.get("keywords", []):
            kw_l = str(kw).strip().lower()
            if kw_l and (kw_l in lowered or kw_l in entity_lowers):
                return entry
    return None


def is_ahead_of_progress(
    entry: Dict[str, Any],
    season_ref: Optional[int],
    episode_ref: Optional[int],
    strict_rewatch_mode: bool = False,
) -> Tuple[bool, str]:
    """Evaluate whether a spoiler for a matched title is ahead of user's watched progress."""
    if entry.get("is_completed") and not strict_rewatch_mode:
        return False, "already_completed"

    user_season = int(entry.get("current_season") or 1)
    user_episode = int(entry.get("current_episode") or 0)

    if season_ref is not None:
        if season_ref < user_season:
            return False, "watched_prior_season"
        if season_ref > user_season:
            return True, "ahead_of_season_progress"
        # Same season: compare episode if available
        if episode_ref is not None:
            if episode_ref <= user_episode:
                return False, "watched_episode"
            return True, "ahead_of_episode_progress"

    if episode_ref is not None and user_season <= 1:
        if episode_ref <= user_episode:
            return False, "watched_episode"
        return True, "ahead_of_episode_progress"

    # Title is actively watched and not completed, and spoiler has no earlier episode marker
    return True, "unfinished_title_revelation"

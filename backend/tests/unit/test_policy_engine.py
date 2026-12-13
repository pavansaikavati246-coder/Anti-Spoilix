from app.protection.policy_engine import evaluate_protection_policy


def _base_context():
    return {
        "rules": {
            "enabled": True,
            "sensitivity": "medium",
            "auto_blur": True,
            "protect_untracked_spoilers": True,
            "strict_rewatch_mode": False,
        },
        "custom_keywords": [{"keyword": "red wedding", "is_regex": False}],
        "protected_websites": [{"domain": "safe.example.com", "mode": "allowlist"}],
        "watchlist": [
            {
                "content_id": "111",
                "title": "Severance",
                "keywords": ["mark scout", "gemma", "ms. casey", "helly"],
                "status": "watching",
                "current_season": 2,
                "current_episode": 4,
                "is_completed": False,
            },
            {
                "content_id": "222",
                "title": "Breaking Bad",
                "keywords": ["walter white", "hank schrader"],
                "status": "completed",
                "current_season": 5,
                "current_episode": 16,
                "is_completed": True,
            },
        ],
    }


def test_allows_watched_episode_spoiler_for_active_series():
    ml_pred = {
        "is_spoiler": True,
        "severity": "potential_spoiler",
        "category": "episode_revelation",
        "confidence": 0.85,
        "entities": ["Severance"],
        "season_ref": 1,
        "episode_ref": 8,
    }
    decision = evaluate_protection_policy(
        text="In Severance Season 1 Episode 8, Helly discovers her outie identity.",
        domain="reddit.com",
        ml_prediction=ml_pred,
        user_context=_base_context(),
    )
    assert decision["action"] == "allow"
    assert decision["reason"] == "watched_prior_season"


def test_blurs_unwatched_future_season_spoiler():
    ml_pred = {
        "is_spoiler": True,
        "severity": "major_spoiler",
        "category": "ending_revelation",
        "confidence": 0.90,
        "entities": ["Severance"],
        "season_ref": 3,
        "episode_ref": 1,
    }
    decision = evaluate_protection_policy(
        text="In Severance Season 3 Episode 1, Mark escapes Lumon.",
        domain="reddit.com",
        ml_prediction=ml_pred,
        user_context=_base_context(),
    )
    assert decision["action"] == "blur"
    assert decision["reason"] == "ahead_of_season_progress"
    assert decision["matched_title"] == "Severance"


def test_allows_completed_series_spoiler_unless_strict_rewatch():
    ctx = _base_context()
    ml_pred = {
        "is_spoiler": True,
        "severity": "major_spoiler",
        "category": "character_death",
        "confidence": 0.92,
        "entities": ["Walter White"],
        "season_ref": 5,
        "episode_ref": 16,
    }
    decision = evaluate_protection_policy(
        text="Walter White dies at the end of Breaking Bad.",
        domain="youtube.com",
        ml_prediction=ml_pred,
        user_context=ctx,
    )
    assert decision["action"] == "allow"
    assert decision["reason"] == "already_completed"


def test_custom_keyword_and_site_allowlist():
    ctx = _base_context()
    non_spoiler_ml = {
        "is_spoiler": False,
        "severity": "non_spoiler",
        "category": "none",
        "confidence": 0.9,
        "entities": [],
        "season_ref": None,
        "episode_ref": None,
    }
    kw_decision = evaluate_protection_policy(
        text="Watching the Red Wedding tonight!",
        domain="reddit.com",
        ml_prediction=non_spoiler_ml,
        user_context=ctx,
    )
    assert kw_decision["action"] == "blur"
    assert kw_decision["reason"] == "custom_keyword:red wedding"

    allow_decision = evaluate_protection_policy(
        text="Watching the Red Wedding tonight!",
        domain="safe.example.com",
        ml_prediction=non_spoiler_ml,
        user_context=ctx,
    )
    assert allow_decision["action"] == "allow"
    assert allow_decision["reason"] == "site_allowlisted"

from app.protection.movie_identifier import identify_movie_in_text
from app.protection.policy_engine import map_four_tier_severity, resolve_two_way_policy


def _base_context():
    return {
        "global_settings": {
            "global_spoiler_detection": True,
            "default_protection_mode": "spoiler_only",
            "default_severity_level": "medium",
            "mandatory_enforce_global_movies": True,
            "mandatory_enforce_complete_mode": False,
            "mandatory_block_configured_sites": False,
            "global_version": 4,
        },
        "global_movies": [
            {
                "id": "gm-1",
                "title": "Kalki 2898 AD",
                "original_title": "Project K",
                "alternative_titles": ["Kalki"],
                "regional_titles": ["కల్కి 2898 ఏడీ"],
                "transliterated_titles": ["Kalki Two Eight Nine Eight"],
                "spelling_variations": ["Kalcki 2898 AD"],
                "character_names": ["Bhairava", "Ashwatthama"],
                "movie_aliases": ["#Kalki2898AD"],
                "protection_mode": "complete_movie_protection",
                "is_mandatory": True,
                "is_active": True,
                "is_archived": False,
            }
        ],
        "personal_movies": [
            {
                "id": "pm-1",
                "title": "Peddi",
                "alternative_titles": ["RC16"],
                "regional_titles": ["పెద్ది"],
                "character_names": [],
                "protection_mode": "spoiler_only",
                "is_active": True,
            },
            {
                "id": "pm-short",
                "title": "War",
                "alternative_titles": [],
                "regional_titles": [],
                "character_names": [],
                "protection_mode": "complete_movie_protection",
                "is_active": True,
            },
        ],
        "global_platforms": [
            {"platform_key": "instagram", "domains": ["instagram.com"], "is_globally_enabled": True, "is_mandatory": False},
            {"platform_key": "tiktok", "domains": ["tiktok.com"], "is_globally_enabled": False, "is_mandatory": False},
            {"platform_key": "youtube", "domains": ["youtube.com"], "is_globally_enabled": True, "is_mandatory": False},
        ],
        "global_websites": [
            {
                "domain": "movierulz",
                "protection_scope": "both",
                "default_blocking_enabled": False,
                "is_mandatory": False,
                "is_active": True,
                "is_archived": False,
            }
        ],
        "personal_platform_prefs": [
            {"platform_key": "tiktok", "is_enabled": True},
        ],
        "personal_website_prefs": [],
        "rules": {"enabled": True, "sensitivity": "medium", "auto_blur": True},
    }


def test_movie_identification_multilingual_and_false_positive_guard():
    ctx = _base_context()
    # Regional script match
    res_telugu = identify_movie_in_text("కల్కి 2898 ఏడీ movie climax twist!", ctx["global_movies"], ctx["personal_movies"])
    assert res_telugu["matched"] is True
    assert res_telugu["movie_title"] == "Kalki 2898 AD"
    assert res_telugu["source"] == "global"

    # Spelling variation match
    res_var = identify_movie_in_text("Check out Kalcki 2898 AD official trailer", ctx["global_movies"], ctx["personal_movies"])
    assert res_var["matched"] is True

    # Character name match
    res_char = identify_movie_in_text("Ashwatthama entry scene in the film was epic", ctx["global_movies"], ctx["personal_movies"])
    assert res_char["matched"] is True

    # Short ambiguous word without movie context should NOT falsely trigger
    res_non_movie = identify_movie_in_text("History class discussed the cold war today", ctx["global_movies"], ctx["personal_movies"])
    assert res_non_movie["matched"] is False

    # Short title WITH movie context cue triggers accurately
    res_movie = identify_movie_in_text("Watch the new War movie teaser poster!", ctx["global_movies"], ctx["personal_movies"])
    assert res_movie["matched"] is True
    assert res_movie["movie_title"] == "War"


def test_global_disabled_platform_cannot_be_enabled_personally():
    ctx = _base_context()
    decision = resolve_two_way_policy(
        text="Kalki 2898 AD ending explained spoiler",
        domain="www.tiktok.com",
        ml_prediction={"severity": "major_spoiler", "confidence": 0.95},
        context=ctx,
    )
    assert decision["global_platform_enabled"] is False
    assert decision["personal_platform_enabled"] is False
    assert decision["effective_protection"] is False
    assert decision["policy_source"] == "disabled_platform"


def test_complete_movie_mode_blocks_trailers_and_posters():
    ctx = _base_context()
    decision = resolve_two_way_policy(
        text="Kalki 2898 AD official poster and trailer released today!",
        domain="www.instagram.com",
        ml_prediction={"severity": "non_spoiler", "confidence": 0.1},
        context=ctx,
    )
    assert decision["effective_protection"] is True
    assert decision["protection_mode"] == "complete_movie_protection"
    assert decision["policy_source"] == "mandatory_global"
    assert decision["action"] in {"blur", "hide"}


def test_spoiler_only_mode_allows_non_spoiler_and_blocks_spoilers():
    ctx = _base_context()
    casual = resolve_two_way_policy(
        text="Excited for Peddi first look release!",
        domain="www.youtube.com",
        ml_prediction={"severity": "non_spoiler", "confidence": 0.15},
        context=ctx,
    )
    assert casual["effective_protection"] is False

    spoiler = resolve_two_way_policy(
        text="Peddi major climax twist hero dies at the end!",
        domain="www.youtube.com",
        ml_prediction={"severity": "major_spoiler", "confidence": 0.91},
        context=ctx,
    )
    assert spoiler["effective_protection"] is True
    assert spoiler["policy_source"] == "personal"
    assert spoiler["severity"] == "critical_spoiler"


def test_website_level_blocking_respects_personal_and_mandatory():
    ctx = _base_context()
    ctx["personal_website_prefs"] = [
        {"domain": "movierulz", "mode": "block", "website_level_block": True}
    ]
    decision = resolve_two_way_policy(
        text="Welcome page",
        domain="movierulz.example",
        ml_prediction={"severity": "non_spoiler", "confidence": 0.0},
        context=ctx,
    )
    assert decision["website_blocked"] is True
    assert decision["action"] == "block_site"


def test_four_tier_severity_mapping():
    assert map_four_tier_severity("non_spoiler", 0.9) == "no_spoiler"
    assert map_four_tier_severity("potential_spoiler", 0.55) == "mild_spoiler"
    assert map_four_tier_severity("major_spoiler", 0.72) == "heavy_spoiler"
    assert map_four_tier_severity("major_spoiler", 0.92) == "critical_spoiler"

import pytest


@pytest.mark.asyncio
async def test_full_user_lifecycle_catalog_watchlist_detection_analytics(client):
    # 1. Register & Login
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "viewer@example.com",
            "password": "StrongPassword123!",
            "display_name": "Viewer One",
            "analytics_opt_in": True,
        },
    )
    assert reg.status_code == 201
    token = reg.json()["tokens"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Search Catalog & Add Severance to Watchlist at S02E02
    search = await client.get("/api/v1/catalog/search?q=Severance", headers=headers)
    assert search.status_code == 200
    items = search.json()
    assert any(i["title"] == "Severance" for i in items)
    sev_id = next(i["id"] for i in items if i["title"] == "Severance")

    wl_add = await client.post(
        "/api/v1/watchlist",
        headers=headers,
        json={"content_id": sev_id, "media_type": "tv", "status": "watching"},
    )
    assert wl_add.status_code == 201

    prog_put = await client.put(
        f"/api/v1/progress/{sev_id}",
        headers=headers,
        json={
            "current_season": 2,
            "current_episode": 2,
            "is_completed": False,
            "status": "watching",
        },
    )
    assert prog_put.status_code == 200
    assert prog_put.json()["current_season"] == 2
    assert prog_put.json()["current_episode"] == 2

    # 3. Run Batch Detection (one safe comment, one major spoiler)
    det = await client.post(
        "/api/v1/detection/batch",
        headers=headers,
        json={
            "domain": "reddit.com",
            "items": [
                {
                    "element_id": "c1",
                    "fingerprint": "fp_safe_1",
                    "text": "The cinematography and lighting in Severance are incredible!",
                },
                {
                    "element_id": "c2",
                    "fingerprint": "fp_spoiler_2",
                    "text": "In the Season 2 Episode 9 finale, Gemma is alive and Ms. Casey is Mark Scout's wife!",
                },
            ],
        },
    )
    assert det.status_code == 200
    decisions = det.json()["decisions"]
    assert len(decisions) == 2
    assert decisions[0]["action"] == "allow"
    assert decisions[1]["is_spoiler"] is True
    assert decisions[1]["action"] == "blur"
    event_id = decisions[1]["detection_event_id"]

    # 3b. Verify new spoiler was automatically captured into dataset DB
    ds_after_det = await client.get("/api/v1/dataset/stats")
    assert ds_after_det.status_code == 200
    assert ds_after_det.json()["live_captured_samples"] >= 1

    # 4. Analytics & Detection History
    overview = await client.get("/api/v1/analytics/overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["items_analyzed"] == 2
    assert overview.json()["spoilers_blocked"] == 1

    history = await client.get("/api/v1/detection/history", headers=headers)
    assert history.status_code == 200
    assert len(history.json()) == 2

    # 5. Feedback submission
    fb = await client.post(
        "/api/v1/feedback",
        headers=headers,
        json={
            "detection_event_id": event_id,
            "fingerprint": "fp_spoiler_2",
            "domain": "reddit.com",
            "feedback_type": "false_positive",
            "notes": "Testing feedback loop",
        },
    )
    assert fb.status_code == 201

    # 5b. Computer Vision /analyze-image endpoint (safe character photo vs spoiler caption + base64)
    img_safe = await client.post(
        "/api/v1/detection/analyze-image",
        headers=headers,
        json={
            "domain": "instagram.com",
            "alt_text": "Portrait of actor on film set",
            "caption_text": "Beautiful lighting and cinematography",
        },
    )
    assert img_safe.status_code == 200
    assert img_safe.json()["is_spoiler"] is False

    img_spoiler = await client.post(
        "/api/v1/detection/analyze-image",
        headers=headers,
        json={
            "domain": "youtube.com",
            "alt_text": "Thumbnail showing villain dies in Season 2 Episode 9 climax ending!",
            "image_base64": "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
        },
    )
    assert img_spoiler.status_code == 200
    assert img_spoiler.json()["is_spoiler"] is True
    assert img_spoiler.json()["protection_level"] in {"MILD", "MODERATE", "HEAVY"}

    # 6. Dynamic Suggestions & Public Stats
    sugg = await client.get("/api/v1/catalog/suggestions", headers=headers)
    assert sugg.status_code == 200
    assert "Severance" in sugg.json()["suggested_titles"]
    assert sugg.json()["suggested_domain"] == "reddit.com"

    pub = await client.get("/api/v1/public/stats")
    assert pub.status_code == 200
    assert pub.json()["catalog_titles"] >= 1
    assert pub.json()["dataset_samples"] >= 1

    pub_cfg = await client.get("/api/v1/public/platform-config")
    assert pub_cfg.status_code == 200
    assert "youtube" in pub_cfg.json()["platforms"]
    assert "instagram" in pub_cfg.json()["platforms"]

    # 6b. Infinite Dataset reflects feedback correction -> user_feedback
    ds_stats = await client.get("/api/v1/dataset/stats")
    assert ds_stats.status_code == 200
    assert ds_stats.json()["by_source"].get("user_feedback", 0) >= 1

    ds_samples = await client.get("/api/v1/dataset/samples?limit=20", headers=headers)
    assert ds_samples.status_code == 200
    captured_sources = {row["source"] for row in ds_samples.json()}
    assert "user_feedback" in captured_sources

    # 7. Privacy Right-to-Erasure
    erased = await client.delete("/api/v1/users/me/data", headers=headers)
    assert erased.status_code == 200
    overview_after = await client.get("/api/v1/analytics/overview", headers=headers)
    assert overview_after.json()["items_analyzed"] == 0

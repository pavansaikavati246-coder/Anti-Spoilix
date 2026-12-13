"""Live HTTP integration smoke test across AI Inference API (8001) and FastAPI Backend (8000)."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import httpx

ROOT = Path(__file__).resolve().parents[2]
PY = sys.executable


def wait_for_health(url: str, timeout_s: float = 15.0) -> dict:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            r = httpx.get(url, timeout=1.5)
            if r.status_code == 200:
                return r.json()
        except Exception:
            pass
        time.sleep(0.4)
    raise RuntimeError(f"Service did not become healthy at {url}")


def main() -> None:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        db_path = Path(tmp) / "smoke.db"
        env_ai = {**os.environ, "PYTHONPATH": str(ROOT)}
        env_be = {
            **os.environ,
            "PYTHONPATH": f"{ROOT}{os.pathsep}{ROOT / 'backend'}",
            "DATABASE_URL": f"sqlite+aiosqlite:///{db_path}",
            "DATABASE_SYNC_URL": f"sqlite:///{db_path}",
            "INFERENCE_SERVICE_URL": "http://127.0.0.1:8001",
        }

        ai_proc = subprocess.Popen(
            [PY, "-m", "uvicorn", "ai_engine.inference.main:app", "--host", "127.0.0.1", "--port", "8001"],
            cwd=str(ROOT),
            env=env_ai,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )
        be_proc = subprocess.Popen(
            [PY, "-m", "uvicorn", "app.main:app", "--app-dir", "backend", "--host", "127.0.0.1", "--port", "8000"],
            cwd=str(ROOT),
            env=env_be,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )

        try:
            ai_health = wait_for_health("http://127.0.0.1:8001/health")
            assert ai_health["model_loaded"] is True, f"AI health unexpected: {ai_health}"

            be_health = wait_for_health("http://127.0.0.1:8000/health")
            assert be_health["database"] == "healthy", f"Backend health unexpected: {be_health}"
            assert be_health["inference"]["status"] == "healthy", f"Inference link unhealthy: {be_health}"

            with httpx.Client(base_url="http://127.0.0.1:8000/api/v1", timeout=5.0) as client:
                reg = client.post(
                    "/auth/register",
                    json={
                        "email": "smoke@example.com",
                        "password": "SmokePassword123!",
                        "display_name": "Smoke Tester",
                        "analytics_opt_in": True,
                    },
                )
                reg.raise_for_status()
                token = reg.json()["tokens"]["access_token"]
                headers = {"Authorization": f"Bearer {token}"}

                cat = client.get("/catalog/search?q=Severance", headers=headers)
                cat.raise_for_status()
                sev_id = next(c["id"] for c in cat.json() if c["title"] == "Severance")

                wl = client.post("/watchlist", headers=headers, json={"content_id": sev_id, "media_type": "tv"})
                wl.raise_for_status()

                prog = client.put(
                    f"/progress/{sev_id}",
                    headers=headers,
                    json={"current_season": 2, "current_episode": 2, "is_completed": False, "status": "watching"},
                )
                prog.raise_for_status()

                det = client.post(
                    "/detection/batch",
                    headers=headers,
                    json={
                        "domain": "reddit.com",
                        "items": [
                            {
                                "element_id": "safe_1",
                                "fingerprint": "fp_safe",
                                "text": "The cinematography and lighting in Severance are wonderful!",
                            },
                            {
                                "element_id": "watched_2",
                                "fingerprint": "fp_watched",
                                "text": "In Severance Season 1 Episode 8, Helly reveals her outie identity.",
                            },
                            {
                                "element_id": "future_3",
                                "fingerprint": "fp_future",
                                "text": "In Severance Season 3 Episode 2, Gemma dies inside Lumon!",
                            },
                        ],
                    },
                )
                det.raise_for_status()
                decisions = {d["element_id"]: d for d in det.json()["decisions"]}
                assert decisions["safe_1"]["action"] == "allow"
                assert decisions["watched_2"]["action"] == "allow"
                assert decisions["future_3"]["action"] == "blur"
                print("LIVE INTEGRATION SMOKE TEST PASSED:", decisions["future_3"])
        finally:
            be_proc.terminate()
            ai_proc.terminate()
            be_proc.wait(timeout=5)
            ai_proc.wait(timeout=5)


if __name__ == "__main__":
    main()

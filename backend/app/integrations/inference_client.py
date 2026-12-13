from typing import Any, Dict, List
import httpx

from app.core.config import get_settings


class InferenceClient:
    """Async HTTP client communicating with the standalone Python AI/NLP Inference API."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def health(self) -> Dict[str, Any]:
        url = f"{self.settings.INFERENCE_SERVICE_URL.rstrip('/')}/health"
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            return {"status": "unavailable", "model_loaded": False, "error": str(exc)}

    async def model_info(self) -> Dict[str, Any]:
        url = f"{self.settings.INFERENCE_SERVICE_URL.rstrip('/')}/model/info"
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            return {"status": "unavailable", "error": str(exc)}

    async def predict_batch(self, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        url = f"{self.settings.INFERENCE_SERVICE_URL.rstrip('/')}/predict/batch"
        async with httpx.AsyncClient(timeout=self.settings.INFERENCE_TIMEOUT_SECONDS) as client:
            resp = await client.post(url, json={"items": items})
            resp.raise_for_status()
            return resp.json()

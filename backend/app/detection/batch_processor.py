from typing import Any, Dict, List, Tuple

from app.detection.cache_manager import classification_cache
from app.integrations.inference_client import InferenceClient


async def classify_with_cache(
    items: List[Dict[str, Any]],
) -> Tuple[str, str, Dict[str, Dict[str, Any]], bool]:
    """
    Resolve ML predictions using classification cache first, calling AI Inference API only for misses.
    Returns (model_version, mode, predictions_by_element_id, used_fallback).
    """
    predictions: Dict[str, Dict[str, Any]] = {}
    misses: List[Dict[str, Any]] = []
    model_version = "unknown"

    for item in items:
        cache_key = f"clf:{item['fingerprint']}"
        cached = await classification_cache.get(cache_key)
        if cached is not None:
            predictions[item["element_id"]] = {**cached, "mode": "cached"}
            model_version = str(cached.get("model_version", model_version))
        else:
            misses.append(item)

    if not misses:
        return model_version, "cached", predictions, False

    client = InferenceClient()
    payload_items = [
        {
            "element_id": m["element_id"],
            "text": m["text"],
            "context_title": m.get("context_title"),
        }
        for m in misses
    ]
    inference_resp = await client.predict_batch(payload_items)
    model_version = str(inference_resp.get("model_version", "1.0.0"))

    miss_by_id = {m["element_id"]: m for m in misses}
    for pred in inference_resp.get("predictions", []):
        eid = pred["element_id"]
        fp = miss_by_id[eid]["fingerprint"]
        await classification_cache.set(f"clf:{fp}", pred)
        predictions[eid] = {**pred, "mode": "cloud_ai"}

    return model_version, "cloud_ai", predictions, False

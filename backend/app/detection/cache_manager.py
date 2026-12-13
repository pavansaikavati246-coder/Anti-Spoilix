import json
import time
from typing import Any, Dict, Optional

from app.core.config import get_settings

try:
    import redis.asyncio as aioredis
except ImportError:
    aioredis = None


class ClassificationCacheManager:
    """Short-lived classification cache (optional Redis with safe in-memory fallback)."""

    def __init__(self) -> None:
        self._memory: Dict[str, tuple[float, Dict[str, Any]]] = {}
        self._redis = None

    async def _get_redis(self):
        settings = get_settings()
        if not settings.REDIS_ENABLED or aioredis is None:
            return None
        if self._redis is None:
            try:
                self._redis = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
            except Exception:
                return None
        return self._redis

    async def get(self, key: str) -> Optional[Dict[str, Any]]:
        r = await self._get_redis()
        if r is not None:
            try:
                val = await r.get(key)
                if val:
                    return json.loads(val)
            except Exception:
                pass
        entry = self._memory.get(key)
        if not entry:
            return None
        exp, data = entry
        if time.monotonic() > exp:
            self._memory.pop(key, None)
            return None
        return data

    async def set(self, key: str, value: Dict[str, Any], ttl_seconds: Optional[int] = None) -> None:
        ttl = ttl_seconds or get_settings().DETECTION_CACHE_TTL_SECONDS
        r = await self._get_redis()
        if r is not None:
            try:
                await r.setex(key, ttl, json.dumps(value))
                return
            except Exception:
                pass
        self._memory[key] = (time.monotonic() + ttl, value)


classification_cache = ClassificationCacheManager()

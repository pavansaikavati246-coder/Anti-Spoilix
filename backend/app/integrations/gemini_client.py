import json
import logging
import re
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger("anti_spoilix.gemini")

ALLOWED_LABELS = {"non_spoiler", "potential_spoiler", "major_spoiler"}
ALLOWED_CATEGORIES = {
    "none",
    "plot_twist",
    "character_death",
    "ending_revelation",
    "identity_revelation",
    "episode_revelation",
}


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _normalize_label(value: Any, fallback: str = "potential_spoiler") -> str:
    val = str(value or "").strip().lower()
    return val if val in ALLOWED_LABELS else fallback


def _normalize_category(value: Any, label: str) -> str:
    if label == "non_spoiler":
        return "none"
    val = str(value or "").strip().lower()
    return val if val in ALLOWED_CATEGORIES else "plot_twist"


class GeminiClient:
    """Optional Google Gemini API integration for auto-labeling & infinite multilingual dataset growth."""

    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def is_configured(self) -> bool:
        return bool(self.settings.GEMINI_API_KEY.strip())

    async def _generate_json(self, prompt: str, temperature: float = 0.2) -> Any:
        if not self.is_configured:
            return None

        url = f"{self.BASE_URL}/{self.settings.GEMINI_MODEL}:generateContent"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        headers = {
            "x-goog-api-key": self.settings.GEMINI_API_KEY.strip(),
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=self.settings.GEMINI_TIMEOUT_SECONDS) as client:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            if not text:
                return None
            return json.loads(_strip_json_fences(text))
        except Exception as exc:
            logger.warning("Gemini API request skipped (%s)", exc)
            return None

    async def classify_spoiler(
        self,
        text: str,
        context_title: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Verify and enrich a newly captured webpage text sample using Gemini."""
        if not self.is_configured:
            return None

        prompt = (
            "You are a multilingual spoiler classification expert for movies, TV series, web series, and anime.\n"
            "Classify the text below and return strict JSON with keys:\n"
            '  "label": one of ["non_spoiler", "potential_spoiler", "major_spoiler"],\n'
            '  "category": one of ["none", "plot_twist", "character_death", "ending_revelation", "identity_revelation", "episode_revelation"],\n'
            '  "language": short ISO code like "en", "hi", "hi-Latn", "te", "te-Latn", "ta", "ta-Latn", "ml", "ml-Latn", "kn", "es", "fr", "ko", "ja",\n'
            '  "content_title": detected movie/show/anime title or null,\n'
            '  "confidence": float between 0.0 and 1.0,\n'
            '  "rationale": short 1-sentence reason (max 200 chars).\n\n'
            f"Context title hint: {context_title or 'Unknown'}\n"
            f"Text: {text[:1000]}"
        )
        parsed = await self._generate_json(prompt, temperature=0.1)
        if not isinstance(parsed, dict):
            return None

        label = _normalize_label(parsed.get("label"))
        category = _normalize_category(parsed.get("category"), label)
        conf_raw = parsed.get("confidence", 0.85)
        try:
            confidence = max(0.0, min(1.0, float(conf_raw)))
        except (TypeError, ValueError):
            confidence = 0.85

        lang = str(parsed.get("language") or "en").strip()[:24] or "en"
        title_raw = parsed.get("content_title")
        content_title = str(title_raw).strip()[:300] if title_raw else (context_title[:300] if context_title else None)
        rationale = str(parsed.get("rationale") or "").strip()[:500] or None

        return {
            "label": label,
            "severity": label,
            "category": category,
            "language": lang,
            "content_title": content_title,
            "confidence": round(confidence, 4),
            "rationale": rationale,
        }

    async def generate_spoiler_samples(
        self,
        topic: str,
        languages: List[str],
        count: int = 8,
    ) -> List[Dict[str, Any]]:
        """Generate fresh multilingual spoiler & non-spoiler training samples for new releases/topics."""
        if not self.is_configured:
            return []

        langs = [l.strip() for l in languages if l.strip()] or ["en", "hi-Latn", "te-Latn", "ta-Latn", "ml-Latn"]
        safe_count = max(2, min(20, int(count)))

        prompt = (
            f"Generate {safe_count} realistic social-media / Reddit / YouTube comment examples discussing '{topic}'.\n"
            f"Spread examples across these language codes: {', '.join(langs)}.\n"
            "Mix roughly 35% major_spoiler, 35% potential_spoiler, and 30% non_spoiler (general hype/opinions without spoilers).\n"
            "For native Indic languages (hi, te, ta, ml, kn), write authentic native script OR transliterated Hinglish/Tenglish/Tanglish/Manglish when '-Latn' is requested.\n"
            "Return a JSON array of objects, each with EXACT keys:\n"
            '  "text": string (12 to 260 chars),\n'
            '  "label": one of ["non_spoiler", "potential_spoiler", "major_spoiler"],\n'
            '  "category": one of ["none", "plot_twist", "character_death", "ending_revelation", "identity_revelation", "episode_revelation"],\n'
            '  "language": language code string from the requested list,\n'
            '  "content_title": title string,\n'
            '  "rationale": brief reason (max 180 chars).\n'
        )
        parsed = await self._generate_json(prompt, temperature=0.7)
        if not isinstance(parsed, list):
            return []

        cleaned: List[Dict[str, Any]] = []
        for item in parsed:
            if not isinstance(item, dict):
                continue
            text = str(item.get("text") or "").strip()
            if len(text) < 10:
                continue
            label = _normalize_label(item.get("label"))
            category = _normalize_category(item.get("category"), label)
            lang = str(item.get("language") or langs[0]).strip()[:24] or "en"
            title = str(item.get("content_title") or topic).strip()[:300]
            rationale = str(item.get("rationale") or "Generated by Gemini dataset builder").strip()[:500]
            cleaned.append(
                {
                    "text": text[:1000],
                    "label": label,
                    "severity": label,
                    "category": category,
                    "language": lang,
                    "content_title": title,
                    "confidence": 0.92,
                    "rationale": rationale,
                }
            )
        return cleaned

    async def resolve_media_metadata(
        self,
        query: str,
        media_type: str = "all",
    ) -> List[Dict[str, Any]]:
        """Fallback catalog resolver via Gemini when external movie/TV APIs return no match."""
        if not self.is_configured or not query.strip():
            return []

        prompt = (
            f"Identify up to 3 real movies, TV series, or anime matching '{query.strip()}' (filter: {media_type}).\n"
            "Return a JSON array of objects with EXACT keys:\n"
            '  "title": official title string,\n'
            '  "media_type": one of ["movie", "tv", "anime"],\n'
            '  "release_date": "YYYY-MM-DD" or null,\n'
            '  "overview": concise 1-sentence spoiler-free premise (max 240 chars),\n'
            '  "genres": array of 1-3 short genre strings.\n'
        )
        parsed = await self._generate_json(prompt, temperature=0.1)
        if not isinstance(parsed, list):
            return []

        results: List[Dict[str, Any]] = []
        for item in parsed[:3]:
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            if not title:
                continue
            m_type = str(item.get("media_type") or "movie").strip().lower()
            if m_type not in {"movie", "tv", "anime"}:
                m_type = "movie"
            genres = [str(g).strip() for g in (item.get("genres") or []) if str(g).strip()][:3]
            rel = item.get("release_date")
            release_date = str(rel).strip()[:10] if rel else None
            results.append(
                {
                    "tmdb_id": None,
                    "external_ref": f"gemini:{title.lower()[:40]}",
                    "media_type": m_type,
                    "title": title[:300],
                    "overview": str(item.get("overview") or "").strip()[:500] or None,
                    "poster_url": None,
                    "release_date": release_date,
                    "genres": genres,
                    "keywords": [title.lower(), *[g.lower() for g in genres]],
                    "metadata_source": "gemini",
                }
            )
        return results

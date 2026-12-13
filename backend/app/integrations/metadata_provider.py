import re
from typing import Any, Dict, List, Optional
from urllib.parse import quote
import httpx

from app.core.config import get_settings
from app.integrations.gemini_client import GeminiClient

HTML_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    return HTML_TAG_RE.sub("", raw).strip()


class TMDBClient:
    """Server-side metadata client using TMDB when configured, plus live TVMaze & iTunes APIs."""

    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def is_configured(self) -> bool:
        return bool(self.settings.TMDB_API_KEY.strip())

    async def search_media(self, query: str, media_type: str = "all") -> List[Dict[str, Any]]:
        clean_q = query.strip()
        if not clean_q:
            return []

        if self.is_configured:
            tmdb_rows = await self._search_tmdb(clean_q, media_type)
            if tmdb_rows:
                return tmdb_rows

        results: List[Dict[str, Any]] = []
        seen_titles = set()

        def _append_unique(rows: List[Dict[str, Any]]) -> None:
            for item in rows:
                t = str(item.get("title") or "").strip().lower()
                if t and t not in seen_titles:
                    seen_titles.add(t)
                    results.append(item)

        _append_unique(await self._search_imdb_suggestions(clean_q, media_type))
        if media_type in ("all", "tv", "anime"):
            _append_unique(await self._search_tvmaze(clean_q, media_type))
        if media_type in ("all", "movie"):
            _append_unique(await self._search_itunes_movies(clean_q))

        if not results:
            _append_unique(await GeminiClient().resolve_media_metadata(clean_q, media_type))
        return results[:15]

    async def _search_imdb_suggestions(self, query: str, requested_type: str) -> List[Dict[str, Any]]:
        encoded = quote(query.lower())
        url = f"https://v3.sg.media-imdb.com/suggestion/x/{encoded}.json"
        try:
            async with httpx.AsyncClient(
                timeout=self.settings.TMDB_TIMEOUT_SECONDS,
                headers={"User-Agent": "Mozilla/5.0"},
            ) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[Dict[str, Any]] = []
        for entry in data.get("d", [])[:10]:
            imdb_id = str(entry.get("id") or "")
            if not imdb_id.startswith("tt"):
                continue
            qid = str(entry.get("qid") or "").lower()
            if qid not in {"movie", "tvseries", "tvminiseries", "tvmovie", "video"}:
                continue
            m_type = "tv" if qid in {"tvseries", "tvminiseries"} else "movie"
            if requested_type == "movie" and m_type != "movie":
                continue
            if requested_type in ("tv", "anime") and m_type != "tv":
                continue

            title = str(entry.get("l") or "").strip()
            if not title:
                continue
            cast = str(entry.get("s") or "").strip()
            year = entry.get("y")
            release_date = f"{year}-01-01" if isinstance(year, int) else None
            poster = (entry.get("i") or {}).get("imageUrl")
            results.append(
                {
                    "tmdb_id": None,
                    "external_ref": f"imdb:{imdb_id}",
                    "media_type": m_type,
                    "title": title,
                    "overview": f"Starring {cast}" if cast else None,
                    "poster_url": poster,
                    "release_date": release_date,
                    "genres": [],
                    "keywords": [title.lower()],
                    "metadata_source": "imdb_suggest",
                }
            )
        return results

    async def _search_tmdb(self, query: str, media_type: str) -> List[Dict[str, Any]]:
        endpoint = "search/multi" if media_type == "all" else f"search/{media_type}"
        url = f"{self.settings.TMDB_BASE_URL}/{endpoint}"
        params = {"api_key": self.settings.TMDB_API_KEY, "query": query, "include_adult": "false"}
        try:
            async with httpx.AsyncClient(timeout=self.settings.TMDB_TIMEOUT_SECONDS) as client:
                resp = await client.get(url, params=params)
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[Dict[str, Any]] = []
        for row in data.get("results", [])[:15]:
            m_type = row.get("media_type") or media_type
            if m_type not in {"movie", "tv"}:
                continue
            poster = row.get("poster_path")
            results.append(
                {
                    "tmdb_id": row.get("id"),
                    "external_ref": f"tmdb:{row.get('id')}",
                    "media_type": m_type,
                    "title": row.get("title") or row.get("name") or "Unknown",
                    "overview": row.get("overview"),
                    "poster_url": f"https://image.tmdb.org/t/p/w500{poster}" if poster else None,
                    "release_date": row.get("release_date") or row.get("first_air_date") or None,
                    "genres": [],
                    "keywords": [],
                    "metadata_source": "tmdb",
                }
            )
        return results

    async def _search_tvmaze(self, query: str, requested_type: str) -> List[Dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=self.settings.TMDB_TIMEOUT_SECONDS) as client:
                resp = await client.get("https://api.tvmaze.com/search/shows", params={"q": query})
                resp.raise_for_status()
                rows = resp.json()
        except Exception:
            return []

        results: List[Dict[str, Any]] = []
        for entry in rows[:10]:
            show = entry.get("show") or {}
            title = show.get("name")
            if not title:
                continue
            genres = show.get("genres") or []
            show_type = "anime" if (requested_type == "anime" or "Anime" in genres) else "tv"
            image = (show.get("image") or {}).get("medium")
            results.append(
                {
                    "tmdb_id": None,
                    "external_ref": f"tvmaze:{show.get('id')}",
                    "tvmaze_id": show.get("id"),
                    "media_type": show_type,
                    "title": title,
                    "overview": _strip_html(show.get("summary")),
                    "poster_url": image,
                    "release_date": show.get("premiered"),
                    "genres": genres,
                    "keywords": [title.lower(), *[g.lower() for g in genres]],
                    "metadata_source": "tvmaze",
                }
            )
        return results

    async def _search_itunes_movies(self, query: str) -> List[Dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=self.settings.TMDB_TIMEOUT_SECONDS) as client:
                resp = await client.get(
                    "https://itunes.apple.com/search",
                    params={"term": query, "media": "movie", "limit": 6},
                )
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[Dict[str, Any]] = []
        for row in data.get("results", []):
            title = row.get("trackName")
            if not title:
                continue
            genre = row.get("primaryGenreName")
            results.append(
                {
                    "tmdb_id": None,
                    "external_ref": f"itunes:{row.get('trackId')}",
                    "media_type": "movie",
                    "title": title,
                    "overview": row.get("longDescription") or row.get("shortDescription"),
                    "poster_url": row.get("artworkUrl100"),
                    "release_date": (row.get("releaseDate") or "")[:10] or None,
                    "genres": [genre] if genre else [],
                    "keywords": [title.lower()],
                    "metadata_source": "itunes",
                }
            )
        return results

    async def fetch_tvmaze_episodes(self, tmdb_or_tvmaze_query_title: str) -> List[Dict[str, Any]]:
        """Fetch live season/episode list from TVMaze by matching title."""
        try:
            async with httpx.AsyncClient(timeout=self.settings.TMDB_TIMEOUT_SECONDS) as client:
                lookup = await client.get(
                    "https://api.tvmaze.com/singlesearch/shows",
                    params={"q": tmdb_or_tvmaze_query_title},
                )
                if lookup.status_code != 200:
                    return []
                show_id = lookup.json().get("id")
                if not show_id:
                    return []
                eps_resp = await client.get(f"https://api.tvmaze.com/shows/{show_id}/episodes")
                if eps_resp.status_code != 200:
                    return []
                return eps_resp.json()
        except Exception:
            return []

    async def fetch_tv_details(self, tmdb_id: int) -> Optional[Dict[str, Any]]:
        if not self.is_configured:
            return None
        url = f"{self.settings.TMDB_BASE_URL}/tv/{tmdb_id}"
        try:
            async with httpx.AsyncClient(timeout=self.settings.TMDB_TIMEOUT_SECONDS) as client:
                resp = await client.get(url, params={"api_key": self.settings.TMDB_API_KEY})
                resp.raise_for_status()
                return resp.json()
        except Exception:
            return None

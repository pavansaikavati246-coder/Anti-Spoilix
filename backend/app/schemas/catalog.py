from datetime import date, datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class CatalogEpisodeSchema(BaseModel):
    episode_number: int
    title: str
    air_date: Optional[date] = None
    overview: Optional[str] = None


class CatalogSeasonSchema(BaseModel):
    season_number: int
    name: Optional[str] = None
    episode_count: int
    air_date: Optional[date] = None
    episodes: List[CatalogEpisodeSchema] = []


class CatalogItemSchema(BaseModel):
    id: str
    tmdb_id: Optional[int] = None
    media_type: str
    title: str
    overview: Optional[str] = None
    poster_url: Optional[str] = None
    release_date: Optional[date] = None
    total_seasons: int = 1
    total_episodes: int = 1
    genres: List[str] = []
    keywords: List[str] = []
    metadata_source: str = "local"
    seasons: List[CatalogSeasonSchema] = []


class WatchlistAddRequest(BaseModel):
    content_id: Optional[str] = None
    tmdb_id: Optional[int] = None
    media_type: Literal["movie", "tv", "anime", "book"] = "tv"
    title: Optional[str] = Field(default=None, max_length=300)
    status: Literal["watching", "completed", "planned", "paused"] = "watching"


class WatchlistItemSchema(BaseModel):
    id: str
    content_id: str
    title: str
    media_type: str
    poster_url: Optional[str] = None
    status: str
    current_season: int
    current_episode: int
    reading_chapter: int = 0
    total_seasons: Optional[int] = None
    total_episodes: Optional[int] = None
    is_completed: bool
    updated_at: datetime


class ProgressUpdateRequest(BaseModel):
    current_season: int = Field(default=1, ge=0, le=100)
    current_episode: int = Field(default=0, ge=0, le=2000)
    reading_chapter: int = Field(default=0, ge=0, le=5000)
    is_completed: bool = False
    status: Literal["watching", "completed", "planned", "paused"] = "watching"

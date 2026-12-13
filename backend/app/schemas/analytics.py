from datetime import date
from typing import Dict
from pydantic import BaseModel


class AnalyticsOverviewSchema(BaseModel):
    pages_protected: int
    items_analyzed: int
    spoilers_detected: int
    spoilers_blocked: int
    active_watchlist_count: int
    supported_websites_count: int = 0
    category_breakdown: Dict[str, int] = {}


class DailyAnalyticsPointSchema(BaseModel):
    date: date
    items_analyzed: int
    spoilers_detected: int
    spoilers_blocked: int


class WebsiteAnalyticsPointSchema(BaseModel):
    domain: str
    items_analyzed: int
    spoilers_detected: int
    spoilers_blocked: int

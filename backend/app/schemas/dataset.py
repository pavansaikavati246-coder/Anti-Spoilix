from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class DatasetSampleSchema(BaseModel):
    id: str
    text: str
    label: str
    severity: str
    category: str
    language: str
    content_title: Optional[str] = None
    source: str
    confidence: float
    verified: bool
    gemini_rationale: Optional[str] = None
    domain: Optional[str] = None
    created_at: datetime


class DatasetStatsResponse(BaseModel):
    total_samples: int
    verified_samples: int
    live_captured_samples: int
    gemini_samples: int
    by_source: Dict[str, int]
    by_label: Dict[str, int]
    by_language: Dict[str, int]
    gemini_configured: bool
    gemini_model: str
    auto_capture_enabled: bool


class DatasetExpandRequest(BaseModel):
    topic: str = Field(default="Trending Movies and Series", min_length=2, max_length=200)
    languages: List[str] = Field(
        default_factory=lambda: ["en", "hi", "hi-Latn", "te", "ta", "ml"],
        min_length=1,
        max_length=10,
    )
    count: int = Field(default=8, ge=2, le=20)


class DatasetExpandResponse(BaseModel):
    inserted_count: int
    skipped_duplicates: int
    total_samples: int
    used_gemini: bool
    samples: List[DatasetSampleSchema]


class DatasetIngestRequest(BaseModel):
    text: str = Field(..., min_length=8, max_length=1000)
    context_title: Optional[str] = Field(default=None, max_length=300)
    domain: Optional[str] = Field(default=None, max_length=255)
    label: Optional[str] = None
    category: Optional[str] = None
    language: Optional[str] = Field(default="en", max_length=24)
    use_gemini: bool = True

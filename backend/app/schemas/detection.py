from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class DetectionTextItemSchema(BaseModel):
    element_id: str = Field(..., min_length=1, max_length=128)
    fingerprint: str = Field(..., min_length=4, max_length=128)
    text: str = Field(..., min_length=1, max_length=8000)
    context_title: Optional[str] = Field(default=None, max_length=300)
    url: Optional[str] = Field(default=None, max_length=1024)


class BatchDetectionRequestSchema(BaseModel):
    domain: str = Field(..., min_length=1, max_length=255)
    page_url: Optional[str] = Field(default=None, max_length=1024)
    page_title: Optional[str] = Field(default=None, max_length=300)
    items: List[DetectionTextItemSchema] = Field(..., min_length=1, max_length=50)


class SingleDetectionRequestSchema(BaseModel):
    domain: str = Field(default="web-tester", max_length=255)
    text: str = Field(..., min_length=1, max_length=8000)
    context_title: Optional[str] = Field(default=None, max_length=300)


class DetectionDecisionSchema(BaseModel):
    element_id: str
    fingerprint: str
    is_spoiler: bool
    severity: Literal["non_spoiler", "potential_spoiler", "major_spoiler"]
    category: Literal[
        "none",
        "plot_twist",
        "character_death",
        "ending_revelation",
        "identity_revelation",
        "episode_revelation",
    ]
    confidence: float
    action: Literal["allow", "blur", "hide"]
    reason: str
    matched_title: Optional[str] = None
    matched_season: Optional[int] = None
    matched_episode: Optional[int] = None
    detected_entities: List[str] = []
    mode: Literal["cloud_ai", "local_fallback", "cached"]
    detection_event_id: Optional[str] = None


class BatchDetectionResponseSchema(BaseModel):
    request_id: str
    model_version: str
    mode: Literal["cloud_ai", "local_fallback", "cached"]
    latency_ms: float
    decisions: List[DetectionDecisionSchema]


class DetectionHistoryEntrySchema(BaseModel):
    id: str
    domain: str
    severity: str
    category: str
    confidence: float
    action_taken: str
    reason: str
    matched_title: Optional[str] = None
    created_at: datetime


class ImageAnalysisRequestSchema(BaseModel):
    domain: str = Field(..., min_length=1, max_length=255)
    image_url: Optional[str] = Field(default=None, max_length=1024)
    alt_text: Optional[str] = Field(default=None, max_length=1000)
    caption_text: Optional[str] = Field(default=None, max_length=2000)
    page_title: Optional[str] = Field(default=None, max_length=300)
    image_base64: Optional[str] = Field(default=None, max_length=500000)


class ImageAnalysisResponseSchema(BaseModel):
    is_spoiler: bool
    protection_level: Literal["MILD", "MODERATE", "HEAVY"]
    severity: Literal["non_spoiler", "potential_spoiler", "major_spoiler"]
    confidence: float
    detected_entities: List[str] = []
    visual_cues: List[str] = []
    reason: str

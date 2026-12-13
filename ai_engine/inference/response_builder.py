from typing import List, Optional
from pydantic import BaseModel, Field


class InferenceItemRequest(BaseModel):
    element_id: str = Field(..., min_length=1, max_length=128)
    text: str = Field(..., min_length=1, max_length=8000)
    context_title: Optional[str] = Field(default=None, max_length=300)


class InferenceBatchRequest(BaseModel):
    items: List[InferenceItemRequest] = Field(..., min_length=1, max_length=50)


class InferenceItemResponse(BaseModel):
    element_id: str
    is_spoiler: bool
    severity: str
    category: str
    confidence: float
    entities: List[str]
    season_ref: Optional[int] = None
    episode_ref: Optional[int] = None
    language: str
    model_version: str


class InferenceBatchResponse(BaseModel):
    model_version: str
    algorithm: str
    predictions: List[InferenceItemResponse]

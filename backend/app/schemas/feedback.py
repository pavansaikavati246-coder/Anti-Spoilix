from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class FeedbackCreateRequest(BaseModel):
    detection_event_id: Optional[str] = None
    fingerprint: str = Field(..., min_length=4, max_length=128)
    domain: str = Field(..., min_length=1, max_length=255)
    feedback_type: Literal["false_positive", "false_negative", "wrong_title", "other"]
    notes: Optional[str] = Field(default=None, max_length=1000)


class FeedbackResponseSchema(BaseModel):
    id: str
    domain: str
    feedback_type: str
    notes: Optional[str] = None
    review_status: str
    created_at: datetime


class FeedbackReviewRequest(BaseModel):
    review_status: Literal["pending", "approved", "dismissed"]

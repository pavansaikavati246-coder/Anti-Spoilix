from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class UserProfileResponse(BaseModel):
    id: str
    email: str
    display_name: str
    role: str
    bio: Optional[str] = None
    preferred_language: str = "en"
    timezone: str = "UTC"
    theme: str = "dark"
    blur_intensity_px: int = 12
    show_warning_badge: bool = True
    analytics_opt_in: bool = True
    store_minimal_history: bool = True
    consent_version: str = "1.0"
    created_at: datetime


class UserProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    bio: Optional[str] = Field(default=None, max_length=500)
    preferred_language: Optional[str] = Field(default=None, max_length=16)
    timezone: Optional[str] = Field(default=None, max_length=64)
    blur_intensity_px: Optional[int] = Field(default=None, ge=4, le=32)
    show_warning_badge: Optional[bool] = None
    analytics_opt_in: Optional[bool] = None
    store_minimal_history: Optional[bool] = None

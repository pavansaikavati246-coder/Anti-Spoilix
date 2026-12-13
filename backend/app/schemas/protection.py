from typing import List, Literal
from pydantic import BaseModel, Field


class CustomKeywordSchema(BaseModel):
    keyword: str = Field(..., min_length=1, max_length=120)
    is_regex: bool = False


class WebsiteRuleSchema(BaseModel):
    domain: str = Field(..., min_length=1, max_length=255)
    mode: Literal["protect", "allowlist", "strict"] = "protect"


class ProtectionRulesSchema(BaseModel):
    enabled: bool = True
    sensitivity: Literal["low", "medium", "high"] = "medium"
    auto_blur: bool = True
    blur_intensity_px: int = Field(default=12, ge=4, le=32)
    protect_untracked_spoilers: bool = True
    strict_rewatch_mode: bool = False
    use_local_fallback: bool = True
    custom_keywords: List[CustomKeywordSchema] = []
    protected_websites: List[WebsiteRuleSchema] = []

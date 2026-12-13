from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class SpoilerPrediction:
    is_spoiler: bool
    severity: str
    category: str
    confidence: float
    entities: List[str] = field(default_factory=list)
    season_ref: Optional[int] = None
    episode_ref: Optional[int] = None
    model_version: str = "uninitialized"

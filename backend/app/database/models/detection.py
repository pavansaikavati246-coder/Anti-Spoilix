from datetime import datetime
import uuid

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class DetectionHistory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "detection_history"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    request_id: Mapped[str] = mapped_column(String(64), nullable=False)
    domain: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), nullable=False)
    item_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    spoiler_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    blocked_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    latency_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)


class DetectionEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "detection_events"

    history_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("detection_history.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    text_fingerprint: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    action_taken: Mapped[str] = mapped_column(String(24), nullable=False)
    reason: Mapped[str] = mapped_column(String(128), nullable=False)
    matched_content_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("content_catalog.id", ondelete="SET NULL"), nullable=True)
    matched_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    matched_season: Mapped[int | None] = mapped_column(Integer, nullable=True)
    matched_episode: Mapped[int | None] = mapped_column(Integer, nullable=True)
    detected_entities: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    user_revealed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class DetectionFeedback(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "detection_feedback"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    detection_event_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("detection_events.id", ondelete="SET NULL"), nullable=True)
    text_fingerprint: Mapped[str] = mapped_column(String(128), nullable=False)
    domain: Mapped[str] = mapped_column(String(255), nullable=False)
    feedback_type: Mapped[str] = mapped_column(String(32), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    review_status: Mapped[str] = mapped_column(String(32), default="pending", index=True, nullable=False)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    movie_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    predicted_severity: Mapped[str | None] = mapped_column(String(32), nullable=True)
    actual_expectation: Mapped[str | None] = mapped_column(String(64), nullable=True)
    admin_resolution_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class SpoilerDatasetSample(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Continuously growing multilingual spoiler dataset stored in PostgreSQL."""

    __tablename__ = "spoiler_dataset_samples"

    text: Mapped[str] = mapped_column(Text, nullable=False)
    text_fingerprint: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    label: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    category: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    language: Mapped[str] = mapped_column(String(24), default="en", index=True, nullable=False)
    content_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    source: Mapped[str] = mapped_column(String(48), default="live_detection", index=True, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.8, nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    gemini_rationale: Mapped[str | None] = mapped_column(String(500), nullable=True)
    domain: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class Spoiler(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """User-scoped detected/saved spoiler records synchronized with Supabase Realtime."""

    __tablename__ = "spoilers"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    keyword: Mapped[str | None] = mapped_column(String(200), nullable=True)
    movie: Mapped[str | None] = mapped_column(String(300), nullable=True)
    content_snippet: Mapped[str] = mapped_column(Text, default="", nullable=False)
    text_fingerprint: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    category: Mapped[str] = mapped_column(String(48), default="plot_twist", nullable=False)
    severity: Mapped[str] = mapped_column(String(32), default="potential_spoiler", nullable=False)
    source_domain: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

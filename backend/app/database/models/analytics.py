from datetime import date, datetime
import uuid

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, JSON, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class AnalyticsEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "analytics_events"

    user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    domain: Mapped[str | None] = mapped_column(String(255), nullable=True)
    event_metadata: Mapped[dict] = mapped_column("metadata", JSON, default=dict, nullable=False)


class AggregatedStatistic(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "aggregated_statistics"
    __table_args__ = (UniqueConstraint("user_id", "stat_date", "domain", name="uq_agg_stats_user_date_domain"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    stat_date: Mapped[date] = mapped_column(Date, nullable=False)
    domain: Mapped[str] = mapped_column(String(255), default="_all_", nullable=False)
    pages_protected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    items_analyzed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    spoilers_detected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    spoilers_blocked: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ModelVersion(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "model_versions"

    version: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    algorithm: Mapped[str] = mapped_column(String(128), nullable=False)
    artifact_path: Mapped[str] = mapped_column(String(512), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    training_samples: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ModelEvaluation(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "model_evaluations"

    model_version_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("model_versions.id", ondelete="CASCADE"), nullable=False)
    dataset_split: Mapped[str] = mapped_column(String(32), default="test", nullable=False)
    accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    precision_score: Mapped[float] = mapped_column(Float, nullable=False)
    recall_score: Mapped[float] = mapped_column(Float, nullable=False)
    f1_score: Mapped[float] = mapped_column(Float, nullable=False)
    false_positive_rate: Mapped[float] = mapped_column(Float, nullable=False)
    false_negative_rate: Mapped[float] = mapped_column(Float, nullable=False)
    confusion_matrix: Mapped[list] = mapped_column(JSON, nullable=False)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

from datetime import datetime
import uuid

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class ProtectionRule(Base):
    __tablename__ = "protection_rules"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sensitivity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    auto_blur: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    blur_intensity_px: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    protect_untracked_spoilers: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    strict_rewatch_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    use_local_fallback: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class CustomKeyword(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "custom_keywords"
    __table_args__ = (UniqueConstraint("user_id", "keyword", name="uq_custom_keywords_user_kw"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    keyword: Mapped[str] = mapped_column(String(120), nullable=False)
    is_regex: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ProtectedWebsite(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "protected_websites"
    __table_args__ = (UniqueConstraint("user_id", "domain", name="uq_protected_websites_user_domain"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    domain: Mapped[str] = mapped_column(String(255), nullable=False)
    mode: Mapped[str] = mapped_column(String(24), default="protect", nullable=False)


class GlobalBlocklist(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Super-Admin managed global spoiler terms/domains pushed to all clients in real time."""

    __tablename__ = "global_blocklist"

    term: Mapped[str] = mapped_column(String(200), unique=True, index=True, nullable=False)
    keyword: Mapped[str | None] = mapped_column(String(200), nullable=True)
    block_type: Mapped[str] = mapped_column(String(24), default="keyword", nullable=False)
    category: Mapped[str] = mapped_column(String(48), default="plot_twist", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

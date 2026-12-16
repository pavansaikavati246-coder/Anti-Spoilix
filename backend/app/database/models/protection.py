from datetime import date, datetime
import uuid

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint, Uuid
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
    default_movie_mode: Mapped[str] = mapped_column(String(32), default="spoiler_only", nullable=False)
    warning_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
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
    website_level_block: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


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


class GlobalMovieBlacklist(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Super-Admin managed global movies with multilingual aliases & protection mode."""

    __tablename__ = "global_movie_blacklist"

    title: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    original_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    alternative_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    regional_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    transliterated_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    spelling_variations: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    character_names: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    movie_aliases: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    language: Mapped[str] = mapped_column(String(64), default="English", nullable=False)
    release_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    release_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    content_type: Mapped[str] = mapped_column(String(32), default="movie", nullable=False)
    protection_mode: Mapped[str] = mapped_column(String(32), default="spoiler_only", nullable=False)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class UserMovieBlacklist(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Owner-isolated personal movie blacklist."""

    __tablename__ = "user_movie_blacklist"
    __table_args__ = (UniqueConstraint("user_id", "title", name="uq_user_movie_blacklist_user_title"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    global_movie_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("global_movie_blacklist.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    alternative_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    regional_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    character_names: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    language: Mapped[str] = mapped_column(String(64), default="English", nullable=False)
    release_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    content_type: Mapped[str] = mapped_column(String(32), default="movie", nullable=False)
    protection_mode: Mapped[str] = mapped_column(String(32), default="spoiler_only", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class GlobalPlatformSetting(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "global_platform_settings"

    platform_key: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    domains: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_globally_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    default_mode: Mapped[str] = mapped_column(String(32), default="spoiler_only", nullable=False)
    integration_status: Mapped[str] = mapped_column(String(32), default="healthy", nullable=False)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class UserPlatformPreference(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "user_platform_preferences"
    __table_args__ = (UniqueConstraint("user_id", "platform_key", name="uq_user_platform_pref"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    platform_key: Mapped[str] = mapped_column(String(48), ForeignKey("global_platform_settings.platform_key", ondelete="CASCADE"), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class GlobalWebsiteSetting(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "global_website_settings"

    domain: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    protection_scope: Mapped[str] = mapped_column(String(32), default="movie_based", nullable=False)
    default_blocking_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class GlobalProtectionSetting(Base):
    __tablename__ = "global_protection_settings"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default="default")
    global_spoiler_detection: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    default_protection_mode: Mapped[str] = mapped_column(String(32), default="spoiler_only", nullable=False)
    default_severity_level: Mapped[str] = mapped_column(String(24), default="medium", nullable=False)
    default_blur_intensity_px: Mapped[int] = mapped_column(Integer, default=14, nullable=False)
    default_warning_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    supported_categories: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    mandatory_enforce_global_movies: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    mandatory_enforce_complete_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    mandatory_block_configured_sites: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    global_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    last_published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class GlobalUpdateHistory(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "global_update_history"

    version_number: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    change_type: Mapped[str] = mapped_column(String(64), default="global_publish", nullable=False)
    change_summary: Mapped[str] = mapped_column(Text, nullable=False)
    snapshot_stats: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    published_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class ExtensionSyncStatus(Base):
    __tablename__ = "extension_sync_status"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    synced_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    extension_version: Mapped[str] = mapped_column(String(32), default="2.1.0", nullable=False)
    client_platform: Mapped[str] = mapped_column(String(32), default="chrome_mv3", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="synced", nullable=False)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

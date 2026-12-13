from datetime import date, datetime
import uuid

from sqlalchemy import Date, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class ContentCatalog(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "content_catalog"

    tmdb_id: Mapped[int | None] = mapped_column(Integer, unique=True, index=True, nullable=True)
    media_type: Mapped[str] = mapped_column(String(24), nullable=False)
    title: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    original_title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    overview: Mapped[str | None] = mapped_column(Text, nullable=True)
    poster_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    release_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    total_seasons: Mapped[int | None] = mapped_column(Integer, default=1, nullable=True)
    total_episodes: Mapped[int | None] = mapped_column(Integer, default=1, nullable=True)
    genres: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    keywords: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    metadata_source: Mapped[str] = mapped_column(String(32), default="local", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    seasons: Mapped[list["Season"]] = relationship(back_populates="content", cascade="all, delete-orphan")


class Season(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "seasons"
    __table_args__ = (UniqueConstraint("content_id", "season_number", name="uq_seasons_content_number"),)

    content_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("content_catalog.id", ondelete="CASCADE"), index=True, nullable=False)
    season_number: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    episode_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    air_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    overview: Mapped[str | None] = mapped_column(Text, nullable=True)

    content: Mapped["ContentCatalog"] = relationship(back_populates="seasons")
    episodes: Mapped[list["Episode"]] = relationship(back_populates="season", cascade="all, delete-orphan")


class Episode(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "episodes"
    __table_args__ = (UniqueConstraint("season_id", "episode_number", name="uq_episodes_season_number"),)

    season_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("seasons.id", ondelete="CASCADE"), index=True, nullable=False)
    episode_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    air_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    overview: Mapped[str | None] = mapped_column(Text, nullable=True)

    season: Mapped["Season"] = relationship(back_populates="episodes")

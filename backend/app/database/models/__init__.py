from app.database.models.analytics import AggregatedStatistic, AnalyticsEvent, ModelEvaluation, ModelVersion
from app.database.models.audit import AuditLog, SystemSetting
from app.database.models.catalog import ContentCatalog, Episode, Season
from app.database.models.detection import DetectionEvent, DetectionFeedback, DetectionHistory, Spoiler, SpoilerDatasetSample
from app.database.models.identity import User, UserRole, UserSession
from app.database.models.profiles import PrivacyConsent, UserPreference, UserProfile
from app.database.models.protection import (
    CustomKeyword,
    ExtensionSyncStatus,
    GlobalBlocklist,
    GlobalMovieBlacklist,
    GlobalPlatformSetting,
    GlobalProtectionSetting,
    GlobalUpdateHistory,
    GlobalWebsiteSetting,
    ProtectedWebsite,
    ProtectionRule,
    UserMovieBlacklist,
    UserPlatformPreference,
)
from app.database.models.watchlist import UserContentProgress, UserWatchlist

__all__ = [
    "User",
    "UserRole",
    "UserSession",
    "UserProfile",
    "UserPreference",
    "PrivacyConsent",
    "ContentCatalog",
    "Season",
    "Episode",
    "UserWatchlist",
    "UserContentProgress",
    "DetectionHistory",
    "DetectionEvent",
    "DetectionFeedback",
    "Spoiler",
    "SpoilerDatasetSample",
    "ProtectionRule",
    "CustomKeyword",
    "GlobalBlocklist",
    "ProtectedWebsite",
    "GlobalMovieBlacklist",
    "UserMovieBlacklist",
    "GlobalPlatformSetting",
    "UserPlatformPreference",
    "GlobalWebsiteSetting",
    "GlobalProtectionSetting",
    "GlobalUpdateHistory",
    "ExtensionSyncStatus",
    "AnalyticsEvent",
    "AggregatedStatistic",
    "ModelVersion",
    "ModelEvaluation",
    "AuditLog",
    "SystemSetting",
]

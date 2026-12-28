export type MovieProtectionMode = "spoiler_only" | "complete_movie_protection";

export type FourTierSeverity =
  | "no_spoiler"
  | "mild_spoiler"
  | "heavy_spoiler"
  | "critical_spoiler";

export type PolicySource =
  | "global"
  | "personal"
  | "mandatory_global"
  | "disabled_platform"
  | "website_block"
  | "global_blocklist"
  | "ai_ml"
  | "none";

export type PlatformKey =
  | "instagram"
  | "facebook"
  | "whatsapp_web"
  | "snapchat_web"
  | "youtube"
  | "reddit"
  | "x"
  | "tiktok"
  | "threads"
  | "discord_web";

export type ProtectionScope = "movie_based" | "website_block" | "both";

export type ContentKind =
  | "movie"
  | "series"
  | "web_series"
  | "short_film"
  | "shorts"
  | "anime"
  | "book"
  | "upcoming";

export interface GlobalMovieRecord {
  id: string;
  title: string;
  original_title?: string | null;
  alternative_titles: string[];
  regional_titles: string[];
  transliterated_titles: string[];
  spelling_variations: string[];
  character_names: string[];
  movie_aliases: string[];
  language: string;
  release_year?: number | null;
  release_date?: string | null;
  content_type: ContentKind;
  protection_mode: MovieProtectionMode;
  is_mandatory: boolean;
  is_active: boolean;
  is_archived: boolean;
  version_number: number;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UserMovieRecord {
  id: string;
  user_id: string;
  global_movie_id?: string | null;
  title: string;
  alternative_titles: string[];
  regional_titles: string[];
  character_names: string[];
  language: string;
  release_year?: number | null;
  content_type?: ContentKind;
  protection_mode: MovieProtectionMode;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface GlobalPlatformSetting {
  id: string;
  platform_key: PlatformKey | string;
  display_name: string;
  domains: string[];
  is_globally_enabled: boolean;
  is_mandatory: boolean;
  default_mode: MovieProtectionMode;
  integration_status: string;
  last_error?: string | null;
  updated_at?: string;
}

export interface UserPlatformPreference {
  id?: string;
  user_id?: string;
  platform_key: PlatformKey | string;
  is_enabled: boolean;
  updated_at?: string;
}

export interface GlobalWebsiteSetting {
  id: string;
  domain: string;
  display_name: string;
  protection_scope: ProtectionScope;
  default_blocking_enabled: boolean;
  is_mandatory: boolean;
  is_active: boolean;
  is_archived: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface UserWebsitePreference {
  id?: string;
  user_id?: string;
  domain: string;
  mode: "protect" | "whitelist" | "block" | "allowlist" | "strict";
  website_level_block: boolean;
}

export interface GlobalProtectionSettings {
  id: string;
  global_spoiler_detection: boolean;
  default_protection_mode: MovieProtectionMode;
  default_severity_level: "low" | "medium" | "high";
  default_blur_intensity_px: number;
  default_warning_enabled: boolean;
  supported_categories: string[];
  mandatory_enforce_global_movies: boolean;
  mandatory_enforce_complete_mode: boolean;
  mandatory_block_configured_sites: boolean;
  global_version: number;
  last_published_at: string;
  updated_at?: string;
}

export interface GlobalUpdateHistoryEntry {
  id: string;
  version_number: number;
  change_type: string;
  change_summary: string;
  snapshot_stats: Record<string, unknown>;
  published_by?: string | null;
  published_at: string;
}

export interface ExtensionSyncState {
  globalVersion: number;
  lastSyncedAt: string;
  syncStatus: "synced" | "syncing" | "offline_cached" | "error";
  lastError?: string | null;
}

export interface MovieIdentificationMatch {
  matched: boolean;
  movieId: string | null;
  movieTitle: string | null;
  matchedTerm: string | null;
  matchType:
    | "title"
    | "original_title"
    | "alternative_title"
    | "regional_title"
    | "transliteration"
    | "spelling_variation"
    | "character_name"
    | "alias"
    | "none";
  source: "global" | "personal" | "both" | "none";
  confidence: number;
  globalMovie?: GlobalMovieRecord | null;
  personalMovie?: UserMovieRecord | null;
}

export interface EffectivePolicyResult {
  platform: string;
  global_platform_enabled: boolean;
  personal_platform_enabled: boolean;
  website_blocked: boolean;
  movie_id: string | null;
  movie_title: string | null;
  global_movie_protected: boolean;
  personal_movie_protected: boolean;
  protection_mode: MovieProtectionMode;
  severity: FourTierSeverity;
  effective_protection: boolean;
  policy_source: PolicySource;
  action: "allow" | "warn" | "blur" | "hide" | "block_site";
  mandatory_locked: boolean;
  global_version: number;
  reason: string;
}

export interface TwoWayPolicyBundle {
  globalSettings: GlobalProtectionSettings;
  globalMovies: GlobalMovieRecord[];
  globalPlatforms: GlobalPlatformSetting[];
  globalWebsites: GlobalWebsiteSetting[];
  personalMovies: UserMovieRecord[];
  personalPlatformPrefs: UserPlatformPreference[];
  personalWebsitePrefs: UserWebsitePreference[];
  personalProtectionEnabled: boolean;
  personalSensitivity: "low" | "medium" | "high";
  personalDefaultMode: MovieProtectionMode;
  personalWarningEnabled: boolean;
  personalBlurPx: number;
}

export type PlatformHealthStatus =
  | "WORKING"
  | "PARTIAL"
  | "DEGRADED"
  | "UNAVAILABLE"
  | "NOT TESTED";

export interface PlatformHealthRecord {
  platformKey: string;
  displayName: string;
  status: PlatformHealthStatus;
  contentDetectionStatus: "ok" | "no_containers" | "restricted" | "error" | "idle";
  lastSuccessfulScan: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  supportedContentTypes: string[];
  limitationNote: string | null;
  protectionStatus: "active" | "paused_user" | "disabled_global" | "allowlisted";
  configVersion: string;
  containersScanned: number;
  blockedCount: number;
}

export interface PlatformSelectorRule {
  platformKey: string;
  containerSelectors: string[];
  textSelectors: string[];
  supportedContentTypes: string[];
  limitationNote?: string;
}

export interface VersionedPlatformConfig {
  version: string;
  publishedAt: string;
  checksum: string;
  source: "bundled_default" | "remote_verified" | "rolled_back";
  platforms: Record<string, PlatformSelectorRule>;
}

export interface PlatformConfigState {
  activeConfig: VersionedPlatformConfig;
  previousConfig: VersionedPlatformConfig | null;
  lastUpdatedAt: string | null;
  lastUpdateError: string | null;
}

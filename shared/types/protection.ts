export type SensitivityLevel = "low" | "medium" | "high";

export type WebsiteRuleMode = "protect" | "allowlist" | "strict";

export interface WebsiteRule {
  id?: string;
  domain: string;
  mode: WebsiteRuleMode;
}

export interface CustomKeywordRule {
  id?: string;
  keyword: string;
  is_regex?: boolean;
}

export interface ProtectionRulesConfig {
  enabled: boolean;
  sensitivity: SensitivityLevel;
  auto_blur: boolean;
  blur_intensity_px: number;
  protect_untracked_spoilers: boolean;
  strict_rewatch_mode: boolean;
  use_local_fallback: boolean;
  custom_keywords: CustomKeywordRule[];
  protected_websites: WebsiteRule[];
}

export type WatchlistStatus = "watching" | "completed" | "planned" | "paused";

export interface WatchlistEntry {
  id: string;
  content_id: string;
  title: string;
  media_type: "movie" | "tv" | "anime" | "book";
  poster_url?: string | null;
  status: WatchlistStatus;
  current_season: number;
  current_episode: number;
  total_seasons?: number | null;
  is_completed: boolean;
  updated_at: string;
}

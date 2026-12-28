import type { ExtensionSettings, LocalProtectionStats } from "../types";
import {
  getStorageLocal,
  getStorageSync,
  setStorageLocal,
  setStorageSync,
} from "./chrome-storage";

const SETTINGS_KEY = "anti_spoilix_settings";
const STATS_KEY = "anti_spoilix_stats";

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  sensitivity: "medium",
  auto_blur: true,
  blur_intensity_px: 12,
  protect_untracked_spoilers: true,
  strict_rewatch_mode: false,
  use_local_fallback: true,
  custom_keywords: [],
  protected_websites: [],
  apiBaseUrl: "https://anti-spoilix-backend.onrender.com/api/v1",
  authToken: null,
  userId: null,
  userEmail: null,
  displayName: null,
  userRole: "USER",
  preferredLanguage: "en",
  bio: "",
  globalBlocklist: [],
  theme: "dark",
  showWarningBadge: true,
  telemetryOptIn: true,
  contextMenuEnabled: true,
  autoUpdateMovieMetadata: true,
  lastMetadataRefreshAt: null,
  disabledCategories: [],
};

export const DEFAULT_STATS: LocalProtectionStats = {
  spoilersDetected: 0,
  spoilersBlocked: 0,
  pagesProtected: 0,
  aiStatus: "local_fallback",
  modelVersion: null,
  modelAlgorithm: null,
  lastSyncedAt: null,
  lastError: null,
};

export async function loadExtensionSettings(): Promise<ExtensionSettings> {
  const local = await getStorageLocal<Partial<ExtensionSettings>>(SETTINGS_KEY, {});
  const synced = await getStorageSync<Partial<ExtensionSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SETTINGS, ...synced, ...local };
}

export async function saveExtensionSettings(
  next: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await loadExtensionSettings();
  const merged: ExtensionSettings = { ...current, ...next };
  await setStorageLocal(SETTINGS_KEY, merged);
  const { authToken: _ignored, ...syncSafe } = merged;
  await setStorageSync(SETTINGS_KEY, syncSafe);
  return merged;
}

export async function loadProtectionStats(): Promise<LocalProtectionStats> {
  return getStorageLocal<LocalProtectionStats>(STATS_KEY, DEFAULT_STATS);
}

export async function updateProtectionStats(
  updater: (prev: LocalProtectionStats) => LocalProtectionStats
): Promise<LocalProtectionStats> {
  const current = await loadProtectionStats();
  const next = updater(current);
  await setStorageLocal(STATS_KEY, next);
  return next;
}

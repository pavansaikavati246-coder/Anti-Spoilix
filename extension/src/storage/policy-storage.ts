import type {
  ExtensionSyncState,
  GlobalPlatformSetting,
  GlobalProtectionSettings,
  TwoWayPolicyBundle,
} from "@anti-spoilix/shared";
import { getStorageLocal, setStorageLocal } from "./chrome-storage";

const POLICY_BUNDLE_KEY = "anti_spoilix_two_way_policy_bundle";
const SYNC_STATE_KEY = "anti_spoilix_sync_state";
const PROTECTION_HISTORY_KEY = "anti_spoilix_protection_history";

export const DEFAULT_GLOBAL_PLATFORMS: GlobalPlatformSetting[] = [
  { id: "def-ig", platform_key: "instagram", display_name: "Instagram", domains: ["instagram.com", "www.instagram.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-fb", platform_key: "facebook", display_name: "Facebook", domains: ["facebook.com", "www.facebook.com", "m.facebook.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-wa", platform_key: "whatsapp_web", display_name: "WhatsApp Web", domains: ["web.whatsapp.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-sc", platform_key: "snapchat_web", display_name: "Snapchat Web", domains: ["web.snapchat.com", "snapchat.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-yt", platform_key: "youtube", display_name: "YouTube", domains: ["youtube.com", "www.youtube.com", "m.youtube.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-rd", platform_key: "reddit", display_name: "Reddit", domains: ["reddit.com", "www.reddit.com", "old.reddit.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-x", platform_key: "x", display_name: "X (Twitter)", domains: ["x.com", "twitter.com", "www.x.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-tt", platform_key: "tiktok", display_name: "TikTok", domains: ["tiktok.com", "www.tiktok.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-th", platform_key: "threads", display_name: "Threads", domains: ["threads.net", "www.threads.net", "threads.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
  { id: "def-dc", platform_key: "discord_web", display_name: "Discord Web", domains: ["discord.com", "ptb.discord.com", "canary.discord.com"], is_globally_enabled: true, is_mandatory: false, default_mode: "spoiler_only", integration_status: "healthy" },
];

export const DEFAULT_GLOBAL_PROTECTION_SETTINGS: GlobalProtectionSettings = {
  id: "default",
  global_spoiler_detection: true,
  default_protection_mode: "spoiler_only",
  default_severity_level: "medium",
  default_blur_intensity_px: 14,
  default_warning_enabled: true,
  supported_categories: [
    "plot_twist",
    "character_death",
    "ending_reveal",
    "identity_reveal",
    "match_outcome",
    "promotional_material",
  ],
  mandatory_enforce_global_movies: true,
  mandatory_enforce_complete_mode: false,
  mandatory_block_configured_sites: false,
  global_version: 1,
  last_published_at: new Date(0).toISOString(),
};

export const DEFAULT_POLICY_BUNDLE: TwoWayPolicyBundle = {
  globalSettings: DEFAULT_GLOBAL_PROTECTION_SETTINGS,
  globalMovies: [],
  globalPlatforms: DEFAULT_GLOBAL_PLATFORMS,
  globalWebsites: [],
  personalMovies: [],
  personalPlatformPrefs: [],
  personalWebsitePrefs: [],
  personalProtectionEnabled: true,
  personalSensitivity: "medium",
  personalDefaultMode: "spoiler_only",
  personalWarningEnabled: true,
  personalBlurPx: 12,
};

export const DEFAULT_SYNC_STATE: ExtensionSyncState = {
  globalVersion: 1,
  lastSyncedAt: "",
  syncStatus: "offline_cached",
  lastError: null,
};

export interface ProtectionHistoryItem {
  id: string;
  timestamp: string;
  domain: string;
  platform: string;
  movieTitle: string | null;
  policySource: string;
  protectionMode: string;
  severity: string;
  action: string;
}

export async function loadTwoWayPolicyBundle(): Promise<TwoWayPolicyBundle> {
  const stored = await getStorageLocal<Partial<TwoWayPolicyBundle>>(POLICY_BUNDLE_KEY, {});
  return {
    ...DEFAULT_POLICY_BUNDLE,
    ...stored,
    globalPlatforms:
      stored.globalPlatforms && stored.globalPlatforms.length > 0
        ? stored.globalPlatforms
        : DEFAULT_GLOBAL_PLATFORMS,
    globalSettings: {
      ...DEFAULT_GLOBAL_PROTECTION_SETTINGS,
      ...(stored.globalSettings ?? {}),
    },
  };
}

export async function saveTwoWayPolicyBundle(
  patch: Partial<TwoWayPolicyBundle>
): Promise<TwoWayPolicyBundle> {
  const current = await loadTwoWayPolicyBundle();
  const next: TwoWayPolicyBundle = {
    ...current,
    ...patch,
    globalSettings: patch.globalSettings
      ? { ...current.globalSettings, ...patch.globalSettings }
      : current.globalSettings,
  };
  await setStorageLocal(POLICY_BUNDLE_KEY, next);
  return next;
}

export async function loadSyncState(): Promise<ExtensionSyncState> {
  return getStorageLocal<ExtensionSyncState>(SYNC_STATE_KEY, DEFAULT_SYNC_STATE);
}

export async function saveSyncState(
  patch: Partial<ExtensionSyncState>
): Promise<ExtensionSyncState> {
  const current = await loadSyncState();
  const next = { ...current, ...patch };
  await setStorageLocal(SYNC_STATE_KEY, next);
  return next;
}

export async function loadProtectionHistory(): Promise<ProtectionHistoryItem[]> {
  return getStorageLocal<ProtectionHistoryItem[]>(PROTECTION_HISTORY_KEY, []);
}

export async function appendProtectionHistory(
  items: ProtectionHistoryItem[]
): Promise<void> {
  if (items.length === 0) return;
  const current = await loadProtectionHistory();
  const merged = [...items, ...current].slice(0, 120);
  await setStorageLocal(PROTECTION_HISTORY_KEY, merged);
}

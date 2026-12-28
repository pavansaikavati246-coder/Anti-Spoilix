import {
  loadTwoWayPolicyBundle,
  saveSyncState,
  saveTwoWayPolicyBundle,
} from "../storage/policy-storage";
import {
  loadExtensionSettings,
  saveExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import { fetchRemoteProtectionRules, probeBackendModelHealth } from "./api.service";
import { fetchAndApplyRemotePlatformConfig } from "./platform-config.service";
import {
  fetchGlobalProtectionFromSupabase,
  fetchSupabaseSyncBundle,
  getActiveSupabaseAuth,
  isSupabaseConfigured,
} from "./supabase.service";

export async function syncRulesFromBackend(): Promise<boolean> {
  let settings = await loadExtensionSettings();
  const [health] = await Promise.all([
    probeBackendModelHealth(settings.apiBaseUrl),
    fetchAndApplyRemotePlatformConfig(settings.apiBaseUrl).catch(() => null),
  ]);
  const nowIso = new Date().toISOString();
  if (settings.autoUpdateMovieMetadata) {
    settings = await saveExtensionSettings({ lastMetadataRefreshAt: nowIso });
  }

  // 1. Refresh Supabase session & sync Two-Way Global + Personal protection under RLS
  if (isSupabaseConfigured()) {
    try {
      await saveSyncState({ syncStatus: "syncing" });
      const supaAuth = await getActiveSupabaseAuth();
      if (supaAuth) {
        if (supaAuth.accessToken !== settings.authToken || supaAuth.userId !== settings.userId) {
          settings = await saveExtensionSettings({
            userId: supaAuth.userId,
            authToken: supaAuth.accessToken,
            userEmail: supaAuth.email ?? settings.userEmail,
          });
        }
        const bundle = await fetchSupabaseSyncBundle(supaAuth.userId);
        if (bundle) {
          const merged = await saveExtensionSettings(bundle.settingsPatch);
          const nextBundle = await saveTwoWayPolicyBundle(bundle.twoWayPatch);
          await saveSyncState({
            globalVersion: Number(nextBundle.globalSettings.global_version || 1),
            lastSyncedAt: nowIso,
            syncStatus: "synced",
            lastError: null,
          });
          await updateProtectionStats((s) => ({
            ...s,
            aiStatus: !merged.enabled
              ? "paused"
              : health.reachable && health.model_loaded
                ? "cloud_ai_active"
                : "local_fallback",
            modelVersion: health.model_version,
            modelAlgorithm: health.algorithm,
            lastSyncedAt: nowIso,
            lastError: null,
          }));
          return true;
        }
      } else {
        // Anonymous / unauthenticated client still retrieves published active global configs
        // without touching any personal settings stored locally.
        const globalOnly = await fetchGlobalProtectionFromSupabase();
        if (globalOnly) {
          const existingBundle = await loadTwoWayPolicyBundle();
          const nextBundle = await saveTwoWayPolicyBundle({
            ...globalOnly,
            personalMovies: existingBundle.personalMovies,
            personalPlatformPrefs: existingBundle.personalPlatformPrefs,
            personalWebsitePrefs: existingBundle.personalWebsitePrefs,
          });
          await saveSyncState({
            globalVersion: Number(nextBundle.globalSettings.global_version || 1),
            lastSyncedAt: nowIso,
            syncStatus: "synced",
            lastError: null,
          });
        }
      }
    } catch (err) {
      await saveSyncState({
        syncStatus: "offline_cached",
        lastError: err instanceof Error ? err.message : "Supabase sync unavailable",
      });
    }
  }

  if (!settings.authToken) {
    await updateProtectionStats((s) => ({
      ...s,
      aiStatus: settings.enabled ? "local_fallback" : "paused",
      modelVersion: health.model_version,
      modelAlgorithm: health.algorithm,
    }));
    return false;
  }

  try {
    const remote = await fetchRemoteProtectionRules(settings.apiBaseUrl, settings.authToken);
    await saveExtensionSettings(remote);
    await updateProtectionStats((s) => ({
      ...s,
      aiStatus: !remote.enabled
        ? "paused"
        : health.reachable && health.model_loaded
          ? "cloud_ai_active"
          : "local_fallback",
      modelVersion: health.model_version,
      modelAlgorithm: health.algorithm,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    }));
    return true;
  } catch (err) {
    await updateProtectionStats((s) => ({
      ...s,
      aiStatus: settings.enabled ? "local_fallback" : "paused",
      lastError: err instanceof Error ? err.message : "Sync failed",
    }));
    return false;
  }
}

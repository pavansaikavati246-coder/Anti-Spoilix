import {
  loadExtensionSettings,
  saveExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import { fetchRemoteProtectionRules, probeBackendModelHealth } from "./api.service";
import {
  fetchSupabaseSyncBundle,
  getActiveSupabaseAuth,
  isSupabaseConfigured,
} from "./supabase.service";

export async function syncRulesFromBackend(): Promise<boolean> {
  let settings = await loadExtensionSettings();
  const health = await probeBackendModelHealth(settings.apiBaseUrl);

  // 1. Refresh Supabase session & sync directly from Supabase tables under RLS
  if (isSupabaseConfigured()) {
    try {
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
          await updateProtectionStats((s) => ({
            ...s,
            aiStatus: !merged.enabled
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
        }
      }
    } catch {
      // Fall back to FastAPI sync below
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

import {
  loadExtensionSettings,
  saveExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import { fetchRemoteProtectionRules, probeBackendModelHealth } from "./api.service";

export async function syncRulesFromBackend(): Promise<boolean> {
  const settings = await loadExtensionSettings();
  const health = await probeBackendModelHealth(settings.apiBaseUrl);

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

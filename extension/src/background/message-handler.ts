import type { FeedbackSubmission, SensitivityLevel } from "@anti-spoilix/shared";
import {
  postFeedback,
  probeBackendModelHealth,
  pushRemoteProtectionRules,
} from "../services/api.service";
import { analyzeBatchWithFallback } from "../services/detection.service";
import { extractSyncPayload, toggleSiteAllowlist } from "../services/protection.service";
import { syncRulesFromBackend } from "../services/sync.service";
import { syncSettingsToSupabase } from "../services/supabase.service";
import { markFingerprintSafe } from "../storage/cache-storage";
import {
  loadExtensionSettings,
  loadProtectionStats,
  saveExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import type { DetectBatchPayload, ExtensionMessage } from "../types";
import { getActiveTabDomain, updateBadge } from "./tab-manager";

export async function handleExtensionMessage(message: ExtensionMessage): Promise<unknown> {
  switch (message.type) {
    case "DETECT_BATCH": {
      const result = await analyzeBatchWithFallback(message.payload as DetectBatchPayload);
      const settings = await loadExtensionSettings();
      updateBadge(settings.enabled, result.mode === "local_fallback");
      return result;
    }

    case "INCREMENT_PAGE": {
      return updateProtectionStats((s) => ({
        ...s,
        pagesProtected: s.pagesProtected + 1,
      }));
    }

    case "GET_STATUS": {
      const settings = await loadExtensionSettings();
      const health = await probeBackendModelHealth(settings.apiBaseUrl);
      const nextStatus = !settings.enabled
        ? "paused"
        : settings.authToken && health.reachable && health.model_loaded
          ? "cloud_ai_active"
          : "local_fallback";
      const stats = await updateProtectionStats((s) => ({
        ...s,
        aiStatus: nextStatus,
        modelVersion: health.model_version ?? s.modelVersion,
        modelAlgorithm: health.algorithm ?? s.modelAlgorithm,
      }));
      const domain = await getActiveTabDomain();
      const siteRule = settings.protected_websites.find((w) => w.domain === domain);
      return {
        settings,
        stats,
        backendReachable: health.reachable,
        currentDomain: domain,
        isCurrentSiteProtected: settings.enabled && siteRule?.mode !== "allowlist",
      };
    }

    case "SET_ENABLED": {
      const enabled = Boolean((message.payload as { enabled: boolean })?.enabled);
      const updated = await saveExtensionSettings({ enabled });
      if (updated.userId) {
        try {
          await syncSettingsToSupabase(updated.userId, updated);
        } catch {
          // Local state preserved
        }
      }
      if (updated.authToken) {
        try {
          await pushRemoteProtectionRules(
            updated.apiBaseUrl,
            updated.authToken,
            extractSyncPayload(updated)
          );
        } catch {
          // Local state preserved
        }
      }
      const health = await probeBackendModelHealth(updated.apiBaseUrl);
      const stats = await updateProtectionStats((s) => ({
        ...s,
        aiStatus: enabled
          ? updated.authToken && health.reachable && health.model_loaded
            ? "cloud_ai_active"
            : "local_fallback"
          : "paused",
      }));
      updateBadge(enabled, stats.aiStatus === "local_fallback");
      return { settings: updated, stats };
    }

    case "SET_SENSITIVITY": {
      const sensitivity = (message.payload as { sensitivity: SensitivityLevel })?.sensitivity;
      const updated = await saveExtensionSettings({ sensitivity });
      if (updated.userId) {
        try {
          await syncSettingsToSupabase(updated.userId, updated);
        } catch {
          // Local state preserved
        }
      }
      if (updated.authToken) {
        try {
          await pushRemoteProtectionRules(
            updated.apiBaseUrl,
            updated.authToken,
            extractSyncPayload(updated)
          );
        } catch {
          // Local state preserved
        }
      }
      return { settings: updated };
    }

    case "TOGGLE_SITE": {
      const domain = String((message.payload as { domain: string })?.domain ?? "");
      const protectedNow = await toggleSiteAllowlist(domain);
      const updated = await loadExtensionSettings();
      if (updated.userId) {
        try {
          await syncSettingsToSupabase(updated.userId, updated);
        } catch {
          // Local state preserved
        }
      }
      return { domain, isProtected: protectedNow };
    }

    case "MARK_SAFE": {
      const p = message.payload as {
        detection_event_id?: string;
        fingerprint: string;
        domain: string;
      };
      await markFingerprintSafe(p.fingerprint);
      const settings = await loadExtensionSettings();
      if (settings.authToken) {
        try {
          await postFeedback(settings.apiBaseUrl, settings.authToken, {
            detection_event_id: p.detection_event_id,
            fingerprint: p.fingerprint,
            domain: p.domain,
            feedback_type: "false_positive",
            notes: "Marked safe by user from webpage overlay",
          });
        } catch {
          // Safe override already stored locally
        }
      }
      return { markedSafe: true };
    }

    case "SUBMIT_FEEDBACK": {
      const settings = await loadExtensionSettings();
      if (!settings.authToken) {
        return { queued: false, reason: "not_authenticated" };
      }
      await postFeedback(
        settings.apiBaseUrl,
        settings.authToken,
        message.payload as FeedbackSubmission
      );
      return { submitted: true };
    }

    case "SYNC_SETTINGS": {
      const ok = await syncRulesFromBackend();
      const stats = await loadProtectionStats();
      return { synced: ok, stats };
    }

    default:
      return { error: "Unknown message type" };
  }
}

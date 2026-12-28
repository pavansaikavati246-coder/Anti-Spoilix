import type { FeedbackSubmission, SensitivityLevel } from "@anti-spoilix/shared";
import {
  postFeedback,
  probeBackendModelHealth,
  pushRemoteProtectionRules,
} from "../services/api.service";
import { analyzeBatchWithFallback } from "../services/detection.service";
import { resolveTwoWayPolicy } from "../services/policy-resolver";
import {
  fetchAndApplyRemotePlatformConfig,
  rollbackPlatformConfig,
} from "../services/platform-config.service";
import { extractSyncPayload, toggleSiteAllowlist } from "../services/protection.service";
import { syncRulesFromBackend } from "../services/sync.service";
import {
  recordPageProtectedInSupabase,
  setUserPlatformPreferenceInSupabase,
  submitFeedbackToSupabase,
  syncSettingsToSupabase,
} from "../services/supabase.service";
import { markFingerprintSafe } from "../storage/cache-storage";
import { loadPlatformConfigState } from "../storage/platform-config-storage";
import {
  loadPlatformHealthMap,
  recordPlatformHealthUpdate,
  type PlatformHealthReportPayload,
} from "../storage/platform-health-storage";
import {
  loadProtectionHistory,
  loadSyncState,
  loadTwoWayPolicyBundle,
  saveTwoWayPolicyBundle,
} from "../storage/policy-storage";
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
      const updated = await updateProtectionStats((s) => ({
        ...s,
        pagesProtected: s.pagesProtected + 1,
      }));
      const [settings, domain] = await Promise.all([loadExtensionSettings(), getActiveTabDomain()]);
      if (settings.userId) {
        void recordPageProtectedInSupabase(settings.userId, domain).catch(() => {});
      }
      return updated;
    }

    case "CHECK_WEBSITE_POLICY": {
      const domain = String((message.payload as { domain?: string })?.domain ?? "");
      const [settings, bundle] = await Promise.all([
        loadExtensionSettings(),
        loadTwoWayPolicyBundle(),
      ]);
      const siteAllowlisted = settings.protected_websites.some(
        (w) =>
          w.mode === "allowlist" &&
          (domain === w.domain || domain.endsWith(`.${w.domain}`))
      );
      const policy = resolveTwoWayPolicy(
        "",
        domain,
        { severity: "non_spoiler", confidence: 0 },
        {
          ...bundle,
          personalProtectionEnabled: settings.enabled,
        }
      );
      return {
        websiteBlocked: policy.website_blocked,
        mandatoryLocked: policy.mandatory_locked,
        platform: policy.platform,
        globalPlatformEnabled: policy.global_platform_enabled,
        personalPlatformEnabled: policy.personal_platform_enabled,
        shieldEnabled: settings.enabled,
        siteAllowlisted,
      };
    }

    case "GET_STATUS": {
      const settings = await loadExtensionSettings();
      const [health, policyBundle, syncState, history] = await Promise.all([
        probeBackendModelHealth(settings.apiBaseUrl),
        loadTwoWayPolicyBundle(),
        loadSyncState(),
        loadProtectionHistory(),
      ]);
      const domain = await getActiveTabDomain();
      const siteRule = settings.protected_websites.find(
        (w) => domain === w.domain || domain.endsWith(`.${w.domain}`)
      );
      const sitePolicy = resolveTwoWayPolicy(
        "",
        domain,
        { severity: "non_spoiler", confidence: 0 },
        { ...policyBundle, personalProtectionEnabled: settings.enabled }
      );
      const isCurrentSiteProtected =
        settings.enabled &&
        siteRule?.mode !== "allowlist" &&
        sitePolicy.global_platform_enabled &&
        sitePolicy.personal_platform_enabled;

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
      return {
        settings,
        stats,
        policyBundle,
        syncState,
        history,
        backendReachable: health.reachable,
        currentDomain: domain,
        isCurrentSiteProtected,
      };
    }

    case "SET_PLATFORM_ENABLED": {
      const { platformKey, enabled } = (message.payload ?? {}) as {
        platformKey: string;
        enabled: boolean;
      };
      const [settings, bundle] = await Promise.all([
        loadExtensionSettings(),
        loadTwoWayPolicyBundle(),
      ]);
      const gp = bundle.globalPlatforms.find((p) => p.platform_key === platformKey);
      if (gp && !gp.is_globally_enabled && enabled) {
        return { error: `Platform "${gp.display_name}" is globally disabled by Super Admin.` };
      }
      const nextPrefs = [
        ...bundle.personalPlatformPrefs.filter((p) => p.platform_key !== platformKey),
        {
          platform_key: platformKey,
          is_enabled: Boolean(enabled),
          updated_at: new Date().toISOString(),
        },
      ];
      const updatedBundle = await saveTwoWayPolicyBundle({ personalPlatformPrefs: nextPrefs });
      if (settings.userId) {
        try {
          await setUserPlatformPreferenceInSupabase(settings.userId, platformKey, Boolean(enabled));
        } catch {
          // Local platform preference saved cleanly
        }
      }
      return { policyBundle: updatedBundle };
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
        movie_title?: string;
      };
      await markFingerprintSafe(p.fingerprint);
      const settings = await loadExtensionSettings();
      if (settings.userId) {
        try {
          await submitFeedbackToSupabase(settings.userId, {
            fingerprint: p.fingerprint,
            domain: p.domain,
            feedback_type: "false_positive",
            movie_title: p.movie_title,
            actual_expectation: "safe_discussion",
            notes: "Marked safe by user from webpage overlay",
          });
        } catch {
          // Local safe override still active
        }
      }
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
      const fpPayload = message.payload as FeedbackSubmission & {
        movie_title?: string;
        predicted_severity?: string;
        actual_expectation?: string;
      };
      let savedInSupabase = false;
      if (settings.userId) {
        try {
          await submitFeedbackToSupabase(settings.userId, {
            fingerprint: fpPayload.fingerprint,
            domain: fpPayload.domain,
            feedback_type: fpPayload.feedback_type,
            movie_title: fpPayload.movie_title,
            predicted_severity: fpPayload.predicted_severity,
            actual_expectation: fpPayload.actual_expectation,
            notes: fpPayload.notes,
          });
          savedInSupabase = true;
        } catch {
          // Ignore error if backend handles it
        }
      }
      if (!settings.authToken && !savedInSupabase) {
        return { queued: false, reason: "not_authenticated" };
      }
      if (settings.authToken) {
        try {
          await postFeedback(
            settings.apiBaseUrl,
            settings.authToken,
            fpPayload
          );
        } catch {
          if (!savedInSupabase) throw new Error("Failed to submit feedback.");
        }
      }
      return { submitted: true };
    }

    case "SYNC_SETTINGS": {
      const ok = await syncRulesFromBackend();
      const stats = await loadProtectionStats();
      return { synced: ok, stats };
    }

    case "REPORT_PLATFORM_HEALTH": {
      const payload = message.payload as PlatformHealthReportPayload;
      if (!payload?.platformKey) return { error: "Missing platformKey" };
      const record = await recordPlatformHealthUpdate(payload);
      return { record };
    }

    case "GET_PLATFORM_HEALTH": {
      const [healthMap, configState] = await Promise.all([
        loadPlatformHealthMap(),
        loadPlatformConfigState(),
      ]);
      return { healthMap, configState };
    }

    case "REFRESH_PLATFORM_CONFIG": {
      const settings = await loadExtensionSettings();
      const configState = await fetchAndApplyRemotePlatformConfig(settings.apiBaseUrl);
      return { configState };
    }

    case "ROLLBACK_PLATFORM_CONFIG": {
      const configState = await rollbackPlatformConfig();
      return { configState };
    }

    case "REFRESH_MOVIE_METADATA": {
      const settings = await loadExtensionSettings();
      const ok = await syncRulesFromBackend();
      const updated = await saveExtensionSettings({
        lastMetadataRefreshAt: new Date().toISOString(),
        autoUpdateMovieMetadata:
          typeof (message.payload as { auto?: boolean })?.auto === "boolean"
            ? Boolean((message.payload as { auto?: boolean }).auto)
            : settings.autoUpdateMovieMetadata,
      });
      return { synced: ok, settings: updated };
    }

    default:
      return { error: "Unknown message type" };
  }
}

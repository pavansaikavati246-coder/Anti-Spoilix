import type { DetectionDecision } from "@anti-spoilix/shared";
import { isPrivateMessagingHost } from "../adapters/messaging.adapter";
import { inferLocally } from "../local-ml/local-inference";
import { getCachedDecisions, putCachedDecisions } from "../storage/cache-storage";
import {
  appendProtectionHistory,
  loadTwoWayPolicyBundle,
  type ProtectionHistoryItem,
} from "../storage/policy-storage";
import {
  loadExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import type { DetectBatchPayload, DetectBatchResult } from "../types";
import { postBatchDetection } from "./api.service";
import { resolveTwoWayPolicy } from "./policy-resolver";
import { recordLiveExtensionScanInSupabase } from "./supabase.service";

const inFlightBatches = new Map<string, Promise<DetectBatchResult>>();

export async function analyzeBatchWithFallback(
  payload: DetectBatchPayload
): Promise<DetectBatchResult> {
  const dedupeKey = `${payload.domain}|${payload.items
    .map((i) => i.fingerprint)
    .sort()
    .join(",")}`;
  const existing = inFlightBatches.get(dedupeKey);
  if (existing) {
    return existing;
  }
  const runPromise = runAnalyzeBatch(payload).finally(() => {
    inFlightBatches.delete(dedupeKey);
  });
  inFlightBatches.set(dedupeKey, runPromise);
  return runPromise;
}

async function runAnalyzeBatch(
  payload: DetectBatchPayload
): Promise<DetectBatchResult> {
  const startedAt = Date.now();
  const [settings, policyBundle] = await Promise.all([
    loadExtensionSettings(),
    loadTwoWayPolicyBundle(),
  ]);

  const effectiveBundle = {
    ...policyBundle,
    personalProtectionEnabled: settings.enabled,
    personalSensitivity: settings.sensitivity,
    personalBlurPx: settings.blur_intensity_px,
  };

  // Evaluate site/platform-level early guard
  const sitePolicy = resolveTwoWayPolicy(
    "",
    payload.domain,
    { severity: "non_spoiler", confidence: 0 },
    effectiveBundle
  );
  if (!sitePolicy.global_platform_enabled) {
    return {
      mode: "local_fallback",
      blurIntensityPx: settings.blur_intensity_px,
      decisions: payload.items.map((item) => ({
        element_id: item.element_id,
        fingerprint: item.fingerprint,
        is_spoiler: false,
        severity: "non_spoiler",
        category: "none",
        confidence: 1,
        action: "allow",
        reason: "platform_globally_disabled",
        detected_entities: [],
        mode: "local_fallback",
        policy_source: "disabled_platform",
      })),
    };
  }

  if (sitePolicy.website_blocked && payload.items.length > 0) {
    return {
      mode: "local_fallback",
      blurIntensityPx: settings.blur_intensity_px,
      decisions: [
        {
          element_id: payload.items[0].element_id,
          fingerprint: payload.items[0].fingerprint,
          is_spoiler: true,
          severity: "major_spoiler",
          category: "plot_twist",
          confidence: 1,
          action: "block_site",
          reason: sitePolicy.reason,
          detected_entities: [],
          mode: "local_fallback",
          policy_source: sitePolicy.policy_source,
          mandatory_locked: sitePolicy.mandatory_locked,
          website_blocked: true,
        },
      ],
    };
  }

  if (!settings.enabled) {
    await updateProtectionStats((s) => ({ ...s, aiStatus: "paused" }));
  }

  const cachedMap = await getCachedDecisions(payload.items.map((i) => i.fingerprint));
  const unresolved = payload.items.filter((i) => !cachedMap[i.fingerprint]);

  let remoteOrFallbackDecisions: DetectionDecision[] = [];
  let activeMode: "cloud_ai" | "local_fallback" | "cached" = "cached";

  // Respect Private Messaging default: keep WhatsApp Web / Snapchat Web / Discord Web local unless explicit consent
  const useLocalPrivacyOnly = isPrivateMessagingHost(payload.domain) && !settings.telemetryOptIn;

  if (unresolved.length > 0) {
    if (settings.authToken && !useLocalPrivacyOnly) {
      try {
        const resp = await postBatchDetection(settings.apiBaseUrl, settings.authToken, {
          domain: payload.domain,
          page_url: payload.pageUrl,
          page_title: payload.pageTitle,
          items: unresolved.map((item) => ({
            element_id: item.element_id,
            fingerprint: item.fingerprint,
            text: item.text,
            context_title: payload.pageTitle,
          })),
        });
        remoteOrFallbackDecisions = resp.decisions;
        activeMode = resp.mode === "cached" ? "cloud_ai" : resp.mode;
        await putCachedDecisions(remoteOrFallbackDecisions);
        await updateProtectionStats((s) => ({
          ...s,
          aiStatus: settings.enabled ? "cloud_ai_active" : "paused",
          modelVersion: resp.model_version,
          lastError: null,
        }));
      } catch (err) {
        if (settings.use_local_fallback) {
          remoteOrFallbackDecisions = inferLocally(unresolved, payload.domain, settings);
          activeMode = "local_fallback";
          await updateProtectionStats((s) => ({
            ...s,
            aiStatus: settings.enabled ? "local_fallback" : "paused",
            lastError: err instanceof Error ? err.message : "Backend unreachable",
          }));
        }
      }
    } else if (settings.use_local_fallback) {
      remoteOrFallbackDecisions = inferLocally(unresolved, payload.domain, settings);
      activeMode = "local_fallback";
      await updateProtectionStats((s) => ({
        ...s,
        aiStatus: settings.enabled ? "local_fallback" : "paused",
      }));
    }
  }

  const byId = new Map<string, DetectionDecision>();
  for (const d of remoteOrFallbackDecisions) {
    byId.set(d.element_id, d);
  }

  const historyBuffer: ProtectionHistoryItem[] = [];
  const finalDecisions: DetectionDecision[] = payload.items.map((item) => {
    const resolved = byId.get(item.element_id);
    let decision = resolved ?? cachedMap[item.fingerprint];
    if (!decision) {
      decision = {
        element_id: item.element_id,
        fingerprint: item.fingerprint,
        is_spoiler: false,
        severity: "non_spoiler" as const,
        category: "none" as const,
        confidence: 0,
        action: "allow" as const,
        reason: "no_decision",
        detected_entities: [],
        mode: "local_fallback" as const,
      };
    } else {
      decision = { ...decision, element_id: item.element_id };
    }

    // Two-Way Policy Resolution Engine evaluation (Global + Personal + Protection Modes)
    const policy = resolveTwoWayPolicy(
      item.text,
      payload.domain,
      {
        severity: decision.severity,
        confidence: decision.confidence,
        category: decision.category,
      },
      effectiveBundle,
      { pageTitle: payload.pageTitle, pageUrl: payload.pageUrl }
    );

    const watchlistSafeReasons = [
      "watched_prior_season",
      "watched_episode",
      "already_completed",
      "untracked_title_allowed",
      "site_allowlisted",
    ];
    const isWatchlistSafeAllow =
      decision.action === "allow" &&
      (watchlistSafeReasons.includes(decision.reason) ||
        decision.reason.startsWith("safe_progress:"));

    const shouldApplyPolicyProtection =
      policy.effective_protection &&
      !(isWatchlistSafeAllow && policy.policy_source === "ai_ml");

    if (shouldApplyPolicyProtection) {
      const protectionLevel =
        policy.severity === "critical_spoiler" || policy.protection_mode === "complete_movie_protection"
          ? "HEAVY"
          : policy.severity === "heavy_spoiler"
            ? "MODERATE"
            : "MILD";
      decision = {
        ...decision,
        is_spoiler: true,
        severity:
          policy.severity === "critical_spoiler" || policy.severity === "heavy_spoiler"
            ? "major_spoiler"
            : "potential_spoiler",
        category: decision.category === "none" ? "plot_twist" : decision.category,
        confidence: Math.max(
          decision.confidence,
          policy.protection_mode === "complete_movie_protection" ? 0.92 : 0.84
        ),
        action: policy.action,
        reason: policy.reason,
        matched_title: policy.movie_title ?? decision.matched_title,
        policy_source: policy.policy_source,
        protection_mode: policy.protection_mode,
        four_tier_severity: policy.severity,
        protection_level: protectionLevel,
        mandatory_locked: policy.mandatory_locked,
        website_blocked: policy.website_blocked,
      };
    } else if (!policy.personal_platform_enabled && !policy.mandatory_locked) {
      return {
        ...decision,
        action: "allow" as const,
        reason: policy.reason,
        policy_source: policy.policy_source,
      };
    }

    // Enforce legacy global_blocklist & custom_keywords overrides when enabled
    if (decision.action === "allow" && settings.enabled) {
      const lowerText = item.text.toLowerCase();
      const matchedGlobal = (settings.globalBlocklist ?? []).find((t) =>
        lowerText.includes(t.toLowerCase())
      );
      const matchedKw = settings.custom_keywords.find((k) =>
        lowerText.includes(k.keyword.toLowerCase())
      );
      if (matchedGlobal || matchedKw) {
        const term = matchedGlobal ?? matchedKw!.keyword;
        decision = {
          ...decision,
          is_spoiler: true,
          severity: "potential_spoiler",
          category: "plot_twist",
          confidence: Math.max(decision.confidence, 0.88),
          action: settings.auto_blur ? "blur" : "hide",
          reason: matchedGlobal ? `global_blocklist:${term}` : `custom_keyword:${term}`,
          matched_title: term,
          policy_source: matchedGlobal ? "global_blocklist" : "personal",
          protection_mode: policy.protection_mode,
          four_tier_severity: "heavy_spoiler",
        };
      }
    }

    if (
      decision.action !== "allow" &&
      !decision.mandatory_locked &&
      settings.disabledCategories.includes(decision.category)
    ) {
      return {
        ...decision,
        action: "allow" as const,
        reason: `category_disabled:${decision.category}`,
      };
    }

    if (decision.action !== "allow") {
      historyBuffer.push({
        id: `${Date.now()}-${item.element_id}`,
        timestamp: new Date().toISOString(),
        domain: payload.domain,
        platform: policy.platform,
        movieTitle: decision.matched_title ?? null,
        policySource: decision.policy_source ?? "ai_ml",
        protectionMode: decision.protection_mode ?? "spoiler_only",
        severity: decision.four_tier_severity ?? decision.severity,
        action: decision.action,
      });
    }
    return decision;
  });

  if (historyBuffer.length > 0) {
    await appendProtectionHistory(historyBuffer);
  }

  const spoilersCount = finalDecisions.filter((d) => d.is_spoiler).length;
  const blockedCount = finalDecisions.filter(
    (d) => d.action === "blur" || d.action === "hide" || d.action === "warn" || d.action === "block_site"
  ).length;

  if (spoilersCount > 0 || blockedCount > 0) {
    await updateProtectionStats((s) => ({
      ...s,
      spoilersDetected: s.spoilersDetected + spoilersCount,
      spoilersBlocked: s.spoilersBlocked + blockedCount,
    }));
  }

  if (settings.userId && payload.items.length > 0) {
    const privateHost = isPrivateMessagingHost(payload.domain);
    const blockedItems = finalDecisions
      .filter((d) => d.action !== "allow")
      .slice(0, 5)
      .map((d) => {
        const srcItem = payload.items.find((i) => i.element_id === d.element_id);
        return {
          fingerprint: d.fingerprint,
          movieTitle: d.matched_title ?? null,
          category: d.category,
          severity: d.four_tier_severity ?? d.severity,
          snippet: privateHost
            ? `[Protected private message on ${payload.domain}]`
            : (srcItem?.text || "Detected spoiler content").slice(0, 280),
          reason: d.reason,
        };
      });

    void recordLiveExtensionScanInSupabase(settings.userId, {
      domain: payload.domain,
      mode: activeMode,
      modelVersion: activeMode === "cloud_ai" ? "calibrated_linear_svm_v2" : "local_fallback_v2",
      itemCount: payload.items.length,
      spoilerCount: spoilersCount,
      blockedCount: blockedCount,
      latencyMs: Date.now() - startedAt,
      blockedItems,
    }).catch(() => {
      // Never block DOM protection if telemetry fails
    });
  }

  return {
    decisions: finalDecisions,
    mode: activeMode,
    blurIntensityPx: settings.blur_intensity_px || policyBundle.globalSettings.default_blur_intensity_px,
  };
}

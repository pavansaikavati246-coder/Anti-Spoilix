import type { DetectionDecision } from "@anti-spoilix/shared";
import { inferLocally } from "../local-ml/local-inference";
import { getCachedDecisions, putCachedDecisions } from "../storage/cache-storage";
import {
  loadExtensionSettings,
  updateProtectionStats,
} from "../storage/settings-storage";
import type { DetectBatchPayload, DetectBatchResult } from "../types";
import { postBatchDetection } from "./api.service";

export async function analyzeBatchWithFallback(
  payload: DetectBatchPayload
): Promise<DetectBatchResult> {
  const settings = await loadExtensionSettings();
  if (!settings.enabled) {
    await updateProtectionStats((s) => ({ ...s, aiStatus: "paused" }));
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
        reason: "protection_disabled",
        detected_entities: [],
        mode: "local_fallback",
      })),
    };
  }

  const cachedMap = await getCachedDecisions(payload.items.map((i) => i.fingerprint));
  const unresolved = payload.items.filter((i) => !cachedMap[i.fingerprint]);

  let remoteOrFallbackDecisions: DetectionDecision[] = [];
  let activeMode: "cloud_ai" | "local_fallback" | "cached" = "cached";

  if (unresolved.length > 0) {
    if (settings.authToken) {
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
          aiStatus: "cloud_ai_active",
          modelVersion: resp.model_version,
          lastError: null,
        }));
      } catch (err) {
        if (settings.use_local_fallback) {
          remoteOrFallbackDecisions = inferLocally(unresolved, payload.domain, settings);
          activeMode = "local_fallback";
          await updateProtectionStats((s) => ({
            ...s,
            aiStatus: "local_fallback",
            lastError: err instanceof Error ? err.message : "Backend unreachable",
          }));
        }
      }
    } else if (settings.use_local_fallback) {
      remoteOrFallbackDecisions = inferLocally(unresolved, payload.domain, settings);
      activeMode = "local_fallback";
      await updateProtectionStats((s) => ({ ...s, aiStatus: "local_fallback" }));
    }
  }

  const byId = new Map<string, DetectionDecision>();
  for (const d of remoteOrFallbackDecisions) {
    byId.set(d.element_id, d);
  }

  const finalDecisions = payload.items.map((item) => {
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

    // Enforce Supabase custom keywords & global blocklist immediately even for cached/cloud allow results
    const lowerText = item.text.toLowerCase();
    const matchedGlobal = (settings.globalBlocklist ?? []).find((t) =>
      lowerText.includes(t.toLowerCase())
    );
    const matchedKw = settings.custom_keywords.find((k) =>
      lowerText.includes(k.keyword.toLowerCase())
    );
    if (decision.action === "allow" && (matchedGlobal || matchedKw)) {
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
      };
    }

    if (
      decision.action !== "allow" &&
      settings.disabledCategories.includes(decision.category)
    ) {
      return {
        ...decision,
        action: "allow" as const,
        reason: `category_disabled:${decision.category}`,
      };
    }
    return decision;
  });

  const spoilersCount = finalDecisions.filter((d) => d.is_spoiler).length;
  const blockedCount = finalDecisions.filter(
    (d) => d.action === "blur" || d.action === "hide"
  ).length;

  if (spoilersCount > 0 || blockedCount > 0) {
    await updateProtectionStats((s) => ({
      ...s,
      spoilersDetected: s.spoilersDetected + spoilersCount,
      spoilersBlocked: s.spoilersBlocked + blockedCount,
    }));
  }

  return {
    decisions: finalDecisions,
    mode: activeMode,
    blurIntensityPx: settings.blur_intensity_px,
  };
}

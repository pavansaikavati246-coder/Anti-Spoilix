import type { DetectionDecision, PlatformHealthStatus } from "@anti-spoilix/shared";
import { resolveSiteAdapter } from "../adapters/adapter-registry";
import {
  getCachedPlatformConfigSync,
  loadPlatformConfigState,
} from "../storage/platform-config-storage";
import type { DetectBatchResult, ExtensionMessage } from "../types";
import { extractDomain } from "../utils/hash";
import { ElementDetector } from "./detector";
import { DebouncedDomObserver, NavigationMonitor, VisibilityMonitor } from "./observer";
import { restoreAllProtections } from "./protection-engine";
import { applySpoilerProtection, applyWebsiteBlockOverlay } from "./spoiler-overlay";

const detector = new ElementDetector();
let pageRegistered = false;
let protectionActive = true;
let scanRunning = false;
let scanQueued = false;
let scanQueuedAllowHidden = false;

async function sendRuntimeMessage<T>(msg: ExtensionMessage): Promise<T | null> {
  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
    return null;
  }
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (response: T) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(response);
    });
  });
}

async function scanDom(allowHidden = false): Promise<void> {
  if (document.hidden && !allowHidden) return;
  if (scanRunning) {
    scanQueued = true;
    if (allowHidden) scanQueuedAllowHidden = true;
    return;
  }
  scanRunning = true;
  const adapter = resolveSiteAdapter(window.location.hostname);
  const trackedKey =
    adapter.resolveSubPlatformKey?.(window.location.hostname) ?? adapter.platformKey;
  const caps = adapter.getCapabilities?.();
  const cfgVersion = getCachedPlatformConfigSync().version;

  try {
    await loadPlatformConfigState().catch(() => null);
    const domain = extractDomain(window.location.href);
    const siteCheck = await sendRuntimeMessage<{
      websiteBlocked: boolean;
      mandatoryLocked: boolean;
      globalPlatformEnabled: boolean;
      personalPlatformEnabled: boolean;
      shieldEnabled: boolean;
      siteAllowlisted?: boolean;
    }>({
      type: "CHECK_WEBSITE_POLICY",
      payload: { domain },
    });

    if (siteCheck) {
      const canProtect =
        siteCheck.shieldEnabled &&
        siteCheck.globalPlatformEnabled &&
        siteCheck.personalPlatformEnabled &&
        !siteCheck.siteAllowlisted;

      if (!canProtect && !siteCheck.mandatoryLocked) {
        if (protectionActive) {
          protectionActive = false;
          restoreAllProtections();
          detector.clear();
        }
        void sendRuntimeMessage({
          type: "REPORT_PLATFORM_HEALTH",
          payload: {
            platformKey: trackedKey,
            status: !siteCheck.globalPlatformEnabled ? "UNAVAILABLE" : "PARTIAL",
            contentDetectionStatus: "idle",
            supportedContentTypes: caps?.supportedContentTypes,
            limitationNote: caps?.limitationNote ?? null,
            protectionStatus: !siteCheck.globalPlatformEnabled
              ? "disabled_global"
              : siteCheck.siteAllowlisted
                ? "allowlisted"
                : "paused_user",
            configVersion: cfgVersion,
          },
        });
        return;
      }

      if (!protectionActive) {
        restoreAllProtections();
        detector.clear();
      }
      protectionActive = true;
      if (siteCheck.websiteBlocked) {
        applyWebsiteBlockOverlay(domain, Boolean(siteCheck.mandatoryLocked));
        void sendRuntimeMessage({
          type: "REPORT_PLATFORM_HEALTH",
          payload: {
            platformKey: trackedKey,
            status: "WORKING",
            contentDetectionStatus: "ok",
            supportedContentTypes: caps?.supportedContentTypes,
            limitationNote: caps?.limitationNote ?? null,
            protectionStatus: "active",
            configVersion: cfgVersion,
            blockedCountDelta: 1,
          },
        });
        return;
      }
    }

    visibilityMonitor.observeLazyImages(document);
    const { items, totalContainersFound } = detector.extractUnseenItems(document, adapter);

    if (!pageRegistered) {
      pageRegistered = true;
      await sendRuntimeMessage({ type: "INCREMENT_PAGE" });
    }

    let blockedDelta = 0;

    if (items.length > 0) {
      for (let i = 0; i < items.length; i += 20) {
        const batch = items.slice(i, i + 20);
        const result = await sendRuntimeMessage<DetectBatchResult>({
          type: "DETECT_BATCH",
          payload: {
            domain,
            pageUrl: window.location.href,
            pageTitle: document.title,
            items: batch.map((b) => ({
              element_id: b.element_id,
              fingerprint: b.fingerprint,
              text: b.text,
            })),
          },
        });

        if (!result?.decisions) continue;

        for (const decision of result.decisions) {
          if (decision.action === "block_site") {
            applyWebsiteBlockOverlay(domain, Boolean(decision.mandatory_locked));
            return;
          }
          if (
            decision.action === "blur" ||
            decision.action === "hide" ||
            decision.action === "warn"
          ) {
            blockedDelta += 1;
            const el = detector.getElement(decision.element_id);
            if (el) {
              applySpoilerProtection(el, decision, result.blurIntensityPx || 14, {
                onReportIncorrect: (dec: DetectionDecision) => {
                  void sendRuntimeMessage({
                    type: "SUBMIT_FEEDBACK",
                    payload: {
                      detection_event_id: dec.detection_event_id ?? undefined,
                      fingerprint: dec.fingerprint,
                      domain,
                      feedback_type: "false_positive",
                      movie_title: dec.matched_title ?? undefined,
                      predicted_severity: dec.four_tier_severity ?? dec.severity,
                      notes: `Reported from ${dec.protection_mode ?? "spoiler_only"} overlay (${dec.policy_source ?? "ai_ml"})`,
                    },
                  });
                },
                onMarkSafe: (dec: DetectionDecision) => {
                  void sendRuntimeMessage({
                    type: "MARK_SAFE",
                    payload: {
                      detection_event_id: dec.detection_event_id ?? undefined,
                      fingerprint: dec.fingerprint,
                      domain,
                      movie_title: dec.matched_title ?? undefined,
                    },
                  });
                },
                onAllowlistSite: () => {
                  void sendRuntimeMessage({
                    type: "TOGGLE_SITE",
                    payload: { domain },
                  }).then(() => {
                    restoreAllProtections();
                    detector.clear();
                  });
                },
              });
            }
          }
        }
      }
    }

    const derivedStatus: PlatformHealthStatus =
      totalContainersFound === 0
        ? "PARTIAL"
        : adapter.requiresLocalPrivacyByDefault || Boolean(caps?.limitationNote)
          ? items.length > 0 || totalContainersFound > 0
            ? "WORKING"
            : "PARTIAL"
          : "WORKING";

    void sendRuntimeMessage({
      type: "REPORT_PLATFORM_HEALTH",
      payload: {
        platformKey: trackedKey,
        status: derivedStatus,
        contentDetectionStatus: totalContainersFound > 0 ? "ok" : "no_containers",
        lastError: null,
        supportedContentTypes: caps?.supportedContentTypes,
        limitationNote: caps?.limitationNote ?? null,
        protectionStatus: "active",
        configVersion: getCachedPlatformConfigSync().version,
        containersScannedDelta: items.length,
        blockedCountDelta: blockedDelta,
      },
    });
  } catch (err) {
    void sendRuntimeMessage({
      type: "REPORT_PLATFORM_HEALTH",
      payload: {
        platformKey: trackedKey,
        status: "DEGRADED",
        contentDetectionStatus: "error",
        lastError: err instanceof Error ? err.message : "DOM scan failure",
        supportedContentTypes: caps?.supportedContentTypes,
        limitationNote: caps?.limitationNote ?? null,
        protectionStatus: "active",
        configVersion: getCachedPlatformConfigSync().version,
      },
    });
  } finally {
    scanRunning = false;
    if (scanQueued) {
      const queuedAllowHidden = scanQueuedAllowHidden;
      scanQueued = false;
      scanQueuedAllowHidden = false;
      setTimeout(() => void scanDom(queuedAllowHidden), 60);
    }
  }
}

const observer = new DebouncedDomObserver(() => {
  void scanDom();
}, 240);

const visibilityMonitor = new VisibilityMonitor(() => {
  void scanDom();
});

const navMonitor = new NavigationMonitor(() => {
  restoreAllProtections();
  detector.clear();
  pageRegistered = false;
  setTimeout(() => void scanDom(), 420);
});

const handleVisibilityChange = () => {
  if (!document.hidden) {
    void scanDom();
  }
};

function cleanup(): void {
  observer.stop();
  visibilityMonitor.stop();
  navMonitor.stop();
  detector.clear();
  document.removeEventListener("visibilitychange", handleVisibilityChange);
}

// Re-evaluate live ONLY when policy/settings/platform config keys change (never on stats/cache writes)
if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (
      area === "local" &&
      (Boolean(changes.anti_spoilix_settings) ||
        Boolean(changes.anti_spoilix_two_way_policy_bundle) ||
        Boolean(changes.anti_spoilix_platform_config_state))
    ) {
      restoreAllProtections();
      detector.clear();
      void scanDom(true);
    }
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg: { type?: string }) => {
    if (msg?.type === "POLICY_UPDATED") {
      restoreAllProtections();
      detector.clear();
      void scanDom(true);
    }
  });
}

document.addEventListener("visibilitychange", handleVisibilityChange);
window.addEventListener("pagehide", cleanup);

visibilityMonitor.start();
void scanDom();
observer.start(document.body);
navMonitor.start();

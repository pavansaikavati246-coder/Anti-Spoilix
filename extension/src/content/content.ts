import type { DetectionDecision } from "@anti-spoilix/shared";
import { resolveSiteAdapter } from "../adapters/adapter-registry";
import type { DetectBatchResult, ExtensionMessage } from "../types";
import { extractDomain } from "../utils/hash";
import { ElementDetector } from "./detector";
import { DebouncedDomObserver, NavigationMonitor } from "./observer";
import { restoreAllProtections } from "./protection-engine";
import { applySpoilerProtection, applyWebsiteBlockOverlay } from "./spoiler-overlay";

const detector = new ElementDetector();
let pageRegistered = false;
let protectionActive = true;
let scanRunning = false;
let scanQueued = false;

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
    return;
  }
  scanRunning = true;
  try {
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
        return;
      }

      if (!protectionActive) {
        // Transitioning OFF -> ON: clear stale tracking attributes so page scans cleanly
        restoreAllProtections();
        detector.clear();
      }
      protectionActive = true;
      if (siteCheck.websiteBlocked) {
        applyWebsiteBlockOverlay(domain, Boolean(siteCheck.mandatoryLocked));
        return;
      }
    }

    const adapter = resolveSiteAdapter(window.location.hostname);
    const items = detector.extractUnseenItems(document, adapter);

    if (!pageRegistered) {
      pageRegistered = true;
      await sendRuntimeMessage({ type: "INCREMENT_PAGE" });
    }

    if (items.length === 0) return;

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
  } finally {
    scanRunning = false;
    if (scanQueued) {
      scanQueued = false;
      setTimeout(() => void scanDom(), 60);
    }
  }
}

const observer = new DebouncedDomObserver(() => {
  void scanDom();
}, 260);

const navMonitor = new NavigationMonitor(() => {
  restoreAllProtections();
  detector.clear();
  pageRegistered = false;
  setTimeout(() => void scanDom(), 450);
});

const handleVisibilityChange = () => {
  if (!document.hidden) {
    void scanDom();
  }
};

// Re-evaluate live ONLY when policy/settings keys change (never on stats/cache writes)
if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (
      area === "local" &&
      (Boolean(changes.anti_spoilix_settings) ||
        Boolean(changes.anti_spoilix_two_way_policy_bundle))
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
window.addEventListener("pagehide", () => {
  observer.stop();
  navMonitor.stop();
  document.removeEventListener("visibilitychange", handleVisibilityChange);
});

void scanDom();
observer.start(document.body);
navMonitor.start();

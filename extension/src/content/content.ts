import type { DetectionDecision } from "@anti-spoilix/shared";
import { resolveSiteAdapter } from "../adapters/adapter-registry";
import type { DetectBatchResult, ExtensionMessage } from "../types";
import { extractDomain } from "../utils/hash";
import { ElementDetector } from "./detector";
import { DebouncedDomObserver, NavigationMonitor } from "./observer";
import { applySpoilerProtection } from "./spoiler-overlay";

const detector = new ElementDetector();
let pageRegistered = false;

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

async function scanDom(): Promise<void> {
  const domain = extractDomain(window.location.href);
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
      if (decision.action === "blur" || decision.action === "hide") {
        const el = detector.getElement(decision.element_id);
        if (el) {
          applySpoilerProtection(el, decision, result.blurIntensityPx || 12, {
            onReportIncorrect: (dec: DetectionDecision) => {
              void sendRuntimeMessage({
                type: "SUBMIT_FEEDBACK",
                payload: {
                  detection_event_id: dec.detection_event_id ?? undefined,
                  fingerprint: dec.fingerprint,
                  domain,
                  feedback_type: "false_positive",
                  notes: "Reported from Anti-Spoilix webpage overlay",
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
                },
              });
            },
          });
        }
      }
    }
  }
}

const observer = new DebouncedDomObserver(() => {
  void scanDom();
}, 300);

const navMonitor = new NavigationMonitor(() => {
  detector.clear();
  pageRegistered = false;
  setTimeout(() => void scanDom(), 500);
});

void scanDom();
observer.start(document.body);
navMonitor.start();

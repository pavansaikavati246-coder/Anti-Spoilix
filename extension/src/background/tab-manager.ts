import { extractDomain } from "../utils/hash";

export async function getActiveTabDomain(): Promise<string> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query) {
    return "unknown";
  }
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tabs[0]?.url;
    return url ? extractDomain(url) : "unknown";
  } catch {
    return "unknown";
  }
}

export function updateBadge(enabled: boolean, isFallback: boolean): void {
  if (typeof chrome === "undefined" || !chrome.action) return;
  if (!enabled) {
    void chrome.action.setBadgeText({ text: "OFF" }).catch(() => {});
    void chrome.action.setBadgeBackgroundColor({ color: "#64748B" }).catch(() => {});
  } else if (isFallback) {
    void chrome.action.setBadgeText({ text: "LOC" }).catch(() => {});
    void chrome.action.setBadgeBackgroundColor({ color: "#F59E0B" }).catch(() => {});
  } else {
    void chrome.action.setBadgeText({ text: "AI" }).catch(() => {});
    void chrome.action.setBadgeBackgroundColor({ color: "#7C3AED" }).catch(() => {});
  }
}

import { extractDomain } from "../utils/hash";

export async function getActiveTabDomain(): Promise<string> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query) {
    return "unknown";
  }
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tabs[0]?.url;
  return url ? extractDomain(url) : "unknown";
}

export function updateBadge(enabled: boolean, isFallback: boolean): void {
  if (typeof chrome === "undefined" || !chrome.action) return;
  if (!enabled) {
    void chrome.action.setBadgeText({ text: "OFF" });
    void chrome.action.setBadgeBackgroundColor({ color: "#64748B" });
  } else if (isFallback) {
    void chrome.action.setBadgeText({ text: "LOC" });
    void chrome.action.setBadgeBackgroundColor({ color: "#F59E0B" });
  } else {
    void chrome.action.setBadgeText({ text: "AI" });
    void chrome.action.setBadgeBackgroundColor({ color: "#7C3AED" });
  }
}

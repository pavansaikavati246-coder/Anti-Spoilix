import { loadExtensionSettings, saveExtensionSettings } from "../storage/settings-storage";
import type { ExtensionMessage } from "../types";
import { registerAlarms } from "./alarm-manager";
import { handleExtensionMessage } from "./message-handler";
import { updateBadge } from "./tab-manager";

const CONTEXT_MENU_ID = "anti-spoilix-add-keyword";

function setupContextMenu(): void {
  if (typeof chrome === "undefined" || !chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Protect "%s" as Anti-Spoilix spoiler keyword',
      contexts: ["selection"],
    });
  });
}

if (typeof chrome !== "undefined") {
  chrome.runtime.onInstalled.addListener(() => {
    setupContextMenu();
    registerAlarms();
    void loadExtensionSettings().then((s) => updateBadge(s.enabled, !s.authToken));
  });

  chrome.runtime.onStartup.addListener(() => {
    registerAlarms();
    void loadExtensionSettings().then((s) => updateBadge(s.enabled, !s.authToken));
  });

  chrome.contextMenus?.onClicked.addListener((info) => {
    if (info.menuItemId === CONTEXT_MENU_ID && info.selectionText) {
      const kw = info.selectionText.trim().slice(0, 80);
      if (!kw) return;
      void loadExtensionSettings().then((s) => {
        if (!s.custom_keywords.some((k) => k.keyword.toLowerCase() === kw.toLowerCase())) {
          return saveExtensionSettings({
            custom_keywords: [...s.custom_keywords, { keyword: kw, is_regex: false }],
          });
        }
        return s;
      });
    }
  });

  chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    handleExtensionMessage(message)
      .then((res) => sendResponse(res))
      .catch((err) =>
        sendResponse({ error: err instanceof Error ? err.message : "Unhandled error" })
      );
    return true;
  });
}

import { syncRulesFromBackend } from "../services/sync.service";
import { isSupabaseConfigured, subscribeToUserRealtime } from "../services/supabase.service";
import { loadExtensionSettings, saveExtensionSettings } from "../storage/settings-storage";
import type { ExtensionMessage } from "../types";
import { registerAlarms } from "./alarm-manager";
import { handleExtensionMessage } from "./message-handler";
import { updateBadge } from "./tab-manager";

const CONTEXT_MENU_ID = "anti-spoilix-add-keyword";
let unsubscribeRealtime: (() => void) | null = null;
let subscribedUserId: string | null = null;

async function ensureBackgroundRealtime(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const s = await loadExtensionSettings();
  if (!s.userId) {
    unsubscribeRealtime?.();
    unsubscribeRealtime = null;
    subscribedUserId = null;
    return;
  }
  if (subscribedUserId === s.userId && unsubscribeRealtime) return;
  unsubscribeRealtime?.();
  subscribedUserId = s.userId;
  unsubscribeRealtime = subscribeToUserRealtime(s.userId, () => {
    void syncRulesFromBackend();
  });
}

function setupContextMenu(): void {
  if (typeof chrome === "undefined" || !chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime?.lastError;
    chrome.contextMenus.create(
      {
        id: CONTEXT_MENU_ID,
        title: 'Protect "%s" as Anti-Spoilix spoiler keyword',
        contexts: ["selection"],
      },
      () => {
        void chrome.runtime?.lastError;
      }
    );
  });
}

if (typeof chrome !== "undefined") {
  chrome.runtime.onInstalled.addListener(() => {
    setupContextMenu();
    registerAlarms();
    void loadExtensionSettings().then((s) => updateBadge(s.enabled, !s.authToken));
    void syncRulesFromBackend();
    void ensureBackgroundRealtime();
  });

  chrome.runtime.onStartup.addListener(() => {
    registerAlarms();
    void loadExtensionSettings().then((s) => updateBadge(s.enabled, !s.authToken));
    void syncRulesFromBackend();
    void ensureBackgroundRealtime();
  });

  void syncRulesFromBackend();
  void ensureBackgroundRealtime();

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
      .then((res) => {
        if (message.type === "SYNC_SETTINGS") {
          void ensureBackgroundRealtime();
        }
        sendResponse(res);
      })
      .catch((err) =>
        sendResponse({ error: err instanceof Error ? err.message : "Unhandled error" })
      );
    return true;
  });
}

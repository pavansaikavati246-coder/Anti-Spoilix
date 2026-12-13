import { syncRulesFromBackend } from "../services/sync.service";

const SYNC_ALARM_NAME = "anti-spoilix-rule-sync";

export function registerAlarms(): void {
  if (typeof chrome === "undefined" || !chrome.alarms) return;
  chrome.alarms.create(SYNC_ALARM_NAME, { periodInMinutes: 15 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM_NAME) {
      void syncRulesFromBackend();
    }
  });
}

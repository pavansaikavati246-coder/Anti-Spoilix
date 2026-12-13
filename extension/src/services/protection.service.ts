import type { ProtectionRulesConfig } from "@anti-spoilix/shared";
import { loadExtensionSettings, saveExtensionSettings } from "../storage/settings-storage";

export async function toggleSiteAllowlist(domain: string): Promise<boolean> {
  const settings = await loadExtensionSettings();
  const existingIdx = settings.protected_websites.findIndex((w) => w.domain === domain);
  const nextSites = [...settings.protected_websites];

  let nowProtected = true;
  if (existingIdx >= 0 && nextSites[existingIdx].mode === "allowlist") {
    nextSites[existingIdx] = { ...nextSites[existingIdx], mode: "protect" };
    nowProtected = true;
  } else if (existingIdx >= 0) {
    nextSites[existingIdx] = { ...nextSites[existingIdx], mode: "allowlist" };
    nowProtected = false;
  } else {
    nextSites.push({ domain, mode: "allowlist" });
    nowProtected = false;
  }

  await saveExtensionSettings({ protected_websites: nextSites });
  return nowProtected;
}

export function extractSyncPayload(rules: ProtectionRulesConfig): ProtectionRulesConfig {
  return {
    enabled: rules.enabled,
    sensitivity: rules.sensitivity,
    auto_blur: rules.auto_blur,
    blur_intensity_px: rules.blur_intensity_px,
    protect_untracked_spoilers: rules.protect_untracked_spoilers,
    strict_rewatch_mode: rules.strict_rewatch_mode,
    use_local_fallback: rules.use_local_fallback,
    custom_keywords: rules.custom_keywords,
    protected_websites: rules.protected_websites,
  };
}

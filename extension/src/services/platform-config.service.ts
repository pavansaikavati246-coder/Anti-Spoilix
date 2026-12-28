import type {
  PlatformConfigState,
  PlatformSelectorRule,
  VersionedPlatformConfig,
} from "@anti-spoilix/shared";
import {
  BUNDLED_DEFAULT_PLATFORM_CONFIG,
  computeConfigChecksum,
  getCachedPlatformRuleSync,
  loadPlatformConfigState,
  savePlatformConfigState,
} from "../storage/platform-config-storage";

export function isValidCssSelector(selector: string): boolean {
  if (!selector || selector.length > 220) return false;
  // Block any script-like injection tokens inside config data
  if (/[<>{}`]|javascript:/i.test(selector)) return false;
  if (typeof document !== "undefined") {
    try {
      document.createDocumentFragment().querySelector(selector);
    } catch {
      return false;
    }
  }
  return true;
}

export function validatePlatformConfig(
  candidate: unknown
): { valid: true; config: VersionedPlatformConfig } | { valid: false; error: string } {
  if (!candidate || typeof candidate !== "object") {
    return { valid: false, error: "Configuration payload is not an object." };
  }
  const obj = candidate as Partial<VersionedPlatformConfig>;
  if (!obj.version || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?$/.test(obj.version)) {
    return { valid: false, error: "Invalid semantic version string." };
  }
  if (!obj.platforms || typeof obj.platforms !== "object") {
    return { valid: false, error: "Missing platforms selector map." };
  }

  const sanitizedPlatforms: Record<string, PlatformSelectorRule> = {};
  const entries = Object.entries(obj.platforms);
  if (entries.length === 0) {
    return { valid: false, error: "Platform selector map cannot be empty." };
  }

  for (const [key, rawRule] of entries) {
    if (!rawRule || typeof rawRule !== "object") {
      return { valid: false, error: `Invalid rule entry for platform '${key}'.` };
    }
    if (!Array.isArray(rawRule.containerSelectors) || rawRule.containerSelectors.length === 0) {
      return {
        valid: false,
        error: `Platform '${key}' must specify at least one container selector.`,
      };
    }
    for (const sel of rawRule.containerSelectors) {
      if (typeof sel !== "string" || !isValidCssSelector(sel)) {
        return { valid: false, error: `Invalid container selector on '${key}': ${String(sel)}` };
      }
    }
    const textSelectors = Array.isArray(rawRule.textSelectors) ? rawRule.textSelectors : [];
    for (const sel of textSelectors) {
      if (typeof sel !== "string" || !isValidCssSelector(sel)) {
        return { valid: false, error: `Invalid text selector on '${key}': ${String(sel)}` };
      }
    }
    sanitizedPlatforms[key] = {
      platformKey: rawRule.platformKey || key,
      containerSelectors: [...rawRule.containerSelectors],
      textSelectors: [...textSelectors],
      supportedContentTypes: Array.isArray(rawRule.supportedContentTypes)
        ? rawRule.supportedContentTypes.map(String)
        : [],
      limitationNote: typeof rawRule.limitationNote === "string" ? rawRule.limitationNote : undefined,
    };
  }

  const expectedChecksum = computeConfigChecksum(obj.version, sanitizedPlatforms);
  if (obj.checksum && obj.checksum !== expectedChecksum) {
    return {
      valid: false,
      error: `Integrity checksum mismatch (expected ${expectedChecksum}, got ${obj.checksum}).`,
    };
  }

  return {
    valid: true,
    config: {
      version: obj.version,
      publishedAt: obj.publishedAt || new Date().toISOString(),
      checksum: expectedChecksum,
      source: obj.source === "rolled_back" ? "rolled_back" : "remote_verified",
      platforms: sanitizedPlatforms,
    },
  };
}

export async function applyValidatedPlatformConfigUpdate(
  candidate: unknown
): Promise<{ applied: boolean; state: PlatformConfigState; error?: string }> {
  const currentState = await loadPlatformConfigState();
  const validation = validatePlatformConfig(candidate);
  if (!validation.valid) {
    const failedState = await savePlatformConfigState({
      ...currentState,
      lastUpdateError: validation.error,
    });
    return { applied: false, state: failedState, error: validation.error };
  }

  // Merge any bundled known platforms omitted in partial remote updates so existing adapters never lose coverage
  const mergedPlatforms: Record<string, PlatformSelectorRule> = {
    ...BUNDLED_DEFAULT_PLATFORM_CONFIG.platforms,
    ...validation.config.platforms,
  };
  const nextActive: VersionedPlatformConfig = {
    ...validation.config,
    platforms: mergedPlatforms,
    checksum: computeConfigChecksum(validation.config.version, mergedPlatforms),
  };

  const nextState = await savePlatformConfigState({
    activeConfig: nextActive,
    previousConfig:
      currentState.activeConfig.version !== nextActive.version
        ? currentState.activeConfig
        : currentState.previousConfig,
    lastUpdatedAt: new Date().toISOString(),
    lastUpdateError: null,
  });

  return { applied: true, state: nextState };
}

export async function rollbackPlatformConfig(): Promise<PlatformConfigState> {
  const currentState = await loadPlatformConfigState();
  const fallbackTarget = currentState.previousConfig ?? BUNDLED_DEFAULT_PLATFORM_CONFIG;
  const rolled: VersionedPlatformConfig = {
    ...fallbackTarget,
    source: "rolled_back",
  };
  return savePlatformConfigState({
    activeConfig: rolled,
    previousConfig: null,
    lastUpdatedAt: new Date().toISOString(),
    lastUpdateError: null,
  });
}

export async function fetchAndApplyRemotePlatformConfig(
  apiBaseUrl: string
): Promise<PlatformConfigState> {
  const current = await loadPlatformConfigState();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const base = apiBaseUrl.replace(/\/$/, "");
    const resp = await fetch(`${base}/public/platform-config`, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} while fetching platform config`);
    }
    const payload = await resp.json();
    const res = await applyValidatedPlatformConfigUpdate(payload);
    return res.state;
  } catch (err) {
    return savePlatformConfigState({
      ...current,
      lastUpdateError: err instanceof Error ? err.message : "Remote platform config fetch failed",
    });
  } finally {
    clearTimeout(timer);
  }
}

export function getEffectiveSelectors(
  platformKey: string,
  bundledFallback: string[]
): string[] {
  const rule = getCachedPlatformRuleSync(platformKey);
  if (!rule || rule.containerSelectors.length === 0) return bundledFallback;
  return Array.from(new Set([...rule.containerSelectors, ...bundledFallback]));
}

import type { PlatformHealthRecord, PlatformHealthStatus } from "@anti-spoilix/shared";
import { getStorageLocal, setStorageLocal } from "./chrome-storage";
import { BUNDLED_DEFAULT_PLATFORM_CONFIG } from "./platform-config-storage";

const PLATFORM_HEALTH_KEY = "anti_spoilix_platform_health_map";

const TRACKED_PLATFORMS: Array<{ key: string; displayName: string }> = [
  { key: "youtube", displayName: "YouTube" },
  { key: "instagram", displayName: "Instagram" },
  { key: "facebook", displayName: "Facebook" },
  { key: "reddit", displayName: "Reddit" },
  { key: "discord_web", displayName: "Discord Web" },
  { key: "whatsapp_web", displayName: "WhatsApp Web" },
  { key: "snapchat_web", displayName: "Snapchat Web" },
  { key: "threads", displayName: "Threads" },
  { key: "tiktok", displayName: "TikTok" },
  { key: "x", displayName: "X (Twitter)" },
  { key: "ibomma", displayName: "iBomma" },
  { key: "indian4movies", displayName: "Indian4Movies" },
  { key: "movieblast", displayName: "MovieBlast" },
  { key: "movierulz", displayName: "MovieRulz" },
  { key: "wikipedia", displayName: "Wikipedia" },
];

export function buildDefaultPlatformHealthMap(
  configVersion = BUNDLED_DEFAULT_PLATFORM_CONFIG.version
): Record<string, PlatformHealthRecord> {
  const map: Record<string, PlatformHealthRecord> = {};
  for (const p of TRACKED_PLATFORMS) {
    const rule = BUNDLED_DEFAULT_PLATFORM_CONFIG.platforms[p.key];
    map[p.key] = {
      platformKey: p.key,
      displayName: p.displayName,
      status: "NOT TESTED",
      contentDetectionStatus: "idle",
      lastSuccessfulScan: null,
      lastAttemptAt: null,
      lastError: null,
      supportedContentTypes: rule?.supportedContentTypes ?? [],
      limitationNote: rule?.limitationNote ?? null,
      protectionStatus: "active",
      configVersion,
      containersScanned: 0,
      blockedCount: 0,
    };
  }
  return map;
}

export async function loadPlatformHealthMap(): Promise<Record<string, PlatformHealthRecord>> {
  const defaults = buildDefaultPlatformHealthMap();
  const stored = await getStorageLocal<Record<string, PlatformHealthRecord>>(
    PLATFORM_HEALTH_KEY,
    {}
  );
  return { ...defaults, ...stored };
}

export interface PlatformHealthReportPayload {
  platformKey: string;
  displayName?: string;
  status: PlatformHealthStatus;
  contentDetectionStatus: PlatformHealthRecord["contentDetectionStatus"];
  lastError?: string | null;
  supportedContentTypes?: string[];
  limitationNote?: string | null;
  protectionStatus: PlatformHealthRecord["protectionStatus"];
  configVersion: string;
  containersScannedDelta?: number;
  blockedCountDelta?: number;
}

export async function recordPlatformHealthUpdate(
  report: PlatformHealthReportPayload
): Promise<PlatformHealthRecord> {
  const map = await loadPlatformHealthMap();
  const existing = map[report.platformKey] ?? {
    platformKey: report.platformKey,
    displayName: report.displayName ?? report.platformKey,
    status: "NOT TESTED",
    contentDetectionStatus: "idle",
    lastSuccessfulScan: null,
    lastAttemptAt: null,
    lastError: null,
    supportedContentTypes: [],
    limitationNote: null,
    protectionStatus: "active",
    configVersion: report.configVersion,
    containersScanned: 0,
    blockedCount: 0,
  };

  const nowIso = new Date().toISOString();
  const next: PlatformHealthRecord = {
    ...existing,
    displayName: report.displayName ?? existing.displayName,
    status: report.status,
    contentDetectionStatus: report.contentDetectionStatus,
    lastAttemptAt: nowIso,
    lastSuccessfulScan:
      report.status === "WORKING" || report.status === "PARTIAL"
        ? nowIso
        : existing.lastSuccessfulScan,
    lastError: report.lastError !== undefined ? report.lastError : existing.lastError,
    supportedContentTypes:
      report.supportedContentTypes && report.supportedContentTypes.length > 0
        ? report.supportedContentTypes
        : existing.supportedContentTypes,
    limitationNote:
      report.limitationNote !== undefined ? report.limitationNote : existing.limitationNote,
    protectionStatus: report.protectionStatus,
    configVersion: report.configVersion || existing.configVersion,
    containersScanned: existing.containersScanned + (report.containersScannedDelta ?? 0),
    blockedCount: existing.blockedCount + (report.blockedCountDelta ?? 0),
  };

  map[report.platformKey] = next;
  await setStorageLocal(PLATFORM_HEALTH_KEY, map);
  return next;
}

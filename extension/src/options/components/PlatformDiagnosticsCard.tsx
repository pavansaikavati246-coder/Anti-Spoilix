import React, { useCallback, useEffect, useState } from "react";
import type { PlatformConfigState, PlatformHealthRecord } from "@anti-spoilix/shared";
import { RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";
import {
  fetchAndApplyRemotePlatformConfig,
  rollbackPlatformConfig,
} from "../../services/platform-config.service";
import {
  BUNDLED_DEFAULT_PLATFORM_CONFIG,
  loadPlatformConfigState,
} from "../../storage/platform-config-storage";
import {
  buildDefaultPlatformHealthMap,
  loadPlatformHealthMap,
} from "../../storage/platform-health-storage";

interface Props {
  apiBaseUrl: string;
  onNotify: (msg: string) => void;
}

const STATUS_BADGE: Record<PlatformHealthRecord["status"], string> = {
  WORKING: "bg-[#22C55E]/20 text-[#22C55E] border-[#22C55E]/40",
  PARTIAL: "bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40",
  DEGRADED: "bg-[#F97316]/20 text-[#FDBA74] border-[#F97316]/40",
  UNAVAILABLE: "bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40",
  "NOT TESTED": "bg-slate-800 text-slate-300 border-slate-700",
};

export const PlatformDiagnosticsCard: React.FC<Props> = ({ apiBaseUrl, onNotify }) => {
  const [healthMap, setHealthMap] = useState<Record<string, PlatformHealthRecord>>(
    buildDefaultPlatformHealthMap()
  );
  const [configState, setConfigState] = useState<PlatformConfigState>({
    activeConfig: BUNDLED_DEFAULT_PLATFORM_CONFIG,
    previousConfig: null,
    lastUpdatedAt: null,
    lastUpdateError: null,
  });
  const [busy, setBusy] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    const [hm, cs] = await Promise.all([loadPlatformHealthMap(), loadPlatformConfigState()]);
    setHealthMap(hm);
    setConfigState(cs);
  }, []);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const handleRefreshConfig = async () => {
    setBusy(true);
    try {
      const nextState = await fetchAndApplyRemotePlatformConfig(apiBaseUrl);
      setConfigState(nextState);
      if (nextState.lastUpdateError) {
        onNotify(`Config update blocked/failed: ${nextState.lastUpdateError}`);
      } else {
        onNotify(`Platform config v${nextState.activeConfig.version} verified & active.`);
      }
      await loadDiagnostics();
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackConfig = async () => {
    setBusy(true);
    try {
      const nextState = await rollbackPlatformConfig();
      setConfigState(nextState);
      onNotify(`Rolled back to known-good platform config v${nextState.activeConfig.version}.`);
      await loadDiagnostics();
    } finally {
      setBusy(false);
    }
  };

  const records = Object.values(healthMap).sort((a, b) =>
    a.displayName.localeCompare(b.displayName)
  );

  return (
    <div className="space-y-4 border-t border-[#303451]/60 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#A855F7]" />
            Platform Health &amp; Dynamic Configuration
          </h3>
          <p className="text-xs text-slate-400">
            Config v{configState.activeConfig.version} ({configState.activeConfig.source}) • Digest{" "}
            <code className="text-slate-300">{configState.activeConfig.checksum}</code> • Data-only
            selectors (no remote code execution)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefreshConfig()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Check Selector Updates
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRollbackConfig()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#A855F7] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Rollback Known-Good
          </button>
        </div>
      </div>

      {configState.lastUpdateError && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]">
          Last configuration check error (known-good v{configState.activeConfig.version} preserved):{" "}
          {configState.lastUpdateError}
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {records.map((rec) => (
          <div
            key={rec.platformKey}
            className="rounded-xl border border-[#303451]/70 bg-[#0B1020]/60 p-3 text-xs space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-white">{rec.displayName}</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[rec.status]}`}
              >
                {rec.status}
              </span>
            </div>
            <div className="text-slate-400">
              Mode: <span className="text-slate-200">{rec.protectionStatus}</span> • Scanned:{" "}
              <span className="text-slate-200">{rec.containersScanned}</span> • Protected:{" "}
              <span className="text-slate-200">{rec.blockedCount}</span> • cfg v{rec.configVersion}
            </div>
            {rec.supportedContentTypes.length > 0 && (
              <div className="text-[11px] text-slate-400">
                Supports: {rec.supportedContentTypes.join(", ")}
              </div>
            )}
            {rec.limitationNote && (
              <div className="text-[11px] text-amber-300/90">Note: {rec.limitationNote}</div>
            )}
            {rec.lastError && (
              <div className="text-[11px] text-rose-400">Error: {rec.lastError}</div>
            )}
            <div className="text-[11px] text-slate-500">
              {rec.lastSuccessfulScan
                ? `Last verified scan: ${new Date(rec.lastSuccessfulScan).toLocaleString()}`
                : "Visit platform in Chrome to run live DOM inspection."}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

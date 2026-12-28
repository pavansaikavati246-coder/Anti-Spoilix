import React, { useState } from "react";
import type {
  ContentKind,
  ExtensionSyncState,
  MovieProtectionMode,
  TwoWayPolicyBundle,
} from "@anti-spoilix/shared";
import {
  Film,
  Flag,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ProtectionHistoryItem } from "../../storage/policy-storage";
import {
  addUserMovieInSupabase,
  deleteUserMovieInSupabase,
  setUserPlatformPreferenceInSupabase,
  setUserWebsitePreferenceInSupabase,
  submitFeedbackToSupabase,
  updateUserMovieInSupabase,
} from "../../services/supabase.service";

interface Props {
  userId: string | null;
  policyBundle: TwoWayPolicyBundle;
  syncState: ExtensionSyncState;
  historyItems: ProtectionHistoryItem[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const LANGUAGES = [
  "English",
  "Telugu",
  "Hindi",
  "Tamil",
  "Malayalam",
  "Kannada",
  "Korean",
  "Japanese",
  "Spanish",
  "Other",
];

export const MoviesPlatformsPanel: React.FC<Props> = ({
  userId,
  policyBundle,
  syncState,
  historyItems,
  onRefresh,
  onNotify,
}) => {
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("English");
  const [contentType, setContentType] = useState<ContentKind>("movie");
  const [releaseYear, setReleaseYear] = useState("");
  const [altTitles, setAltTitles] = useState("");
  const [regionalTitles, setRegionalTitles] = useState("");
  const [characterNames, setCharacterNames] = useState("");
  const [mode, setMode] = useState<MovieProtectionMode>("spoiler_only");
  const [filterQ, setFilterQ] = useState("");
  const [saving, setSaving] = useState(false);

  const [reportMovie, setReportMovie] = useState("");
  const [reportNotes, setReportNotes] = useState("");
  const [reportType, setReportType] = useState<"false_positive" | "false_negative" | "wrong_title">(
    "false_positive"
  );

  const handleAddPersonalMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !title.trim()) {
      onNotify("Please sign in first to add personal movie protection rules.");
      return;
    }
    setSaving(true);
    try {
      const splitList = (raw: string) =>
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

      await addUserMovieInSupabase(userId, {
        title: title.trim(),
        language,
        release_year: releaseYear ? Number(releaseYear) : null,
        content_type: contentType,
        alternative_titles: splitList(altTitles),
        regional_titles: splitList(regionalTitles),
        character_names: splitList(characterNames),
        protection_mode: mode,
      });
      setTitle("");
      setReleaseYear("");
      setAltTitles("");
      setRegionalTitles("");
      setCharacterNames("");
      await onRefresh();
      onNotify("Personal movie added to your isolated blacklist.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save movie.");
    } finally {
      setSaving(false);
    }
  };

  const filteredPersonal = policyBundle.personalMovies.filter((m) =>
    `${m.title} ${m.language}`.toLowerCase().includes(filterQ.toLowerCase())
  );

  const filteredGlobal = policyBundle.globalMovies.filter((m) =>
    `${m.title} ${m.language}`.toLowerCase().includes(filterQ.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Sync Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#303451] bg-[#0B1020]/70 p-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Film className="h-5 w-5 text-[#A855F7]" />
            Two-Way Movie & Platform Protection
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Global policies v{policyBundle.globalSettings.global_version} •{" "}
            {syncState.syncStatus === "synced" ? "Synchronized Live" : "Offline Cached Mode"}
            {syncState.lastSyncedAt ? ` • Last sync: ${new Date(syncState.lastSyncedAt).toLocaleString()}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#303451] bg-[#151A2E] px-3.5 py-2 text-xs font-semibold hover:border-[#A855F7]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#A855F7]" /> Sync Global Rules
        </button>
      </div>

      {/* Add Personal Movie Form */}
      <form
        onSubmit={handleAddPersonalMovie}
        className="space-y-3 rounded-2xl border border-[#303451] bg-[#0B1020]/60 p-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-purple-300">
            Add Personal Movie Protection (Isolated to Your Account)
          </h3>
          <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold text-purple-300">
            PERSONAL BLOCK
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Title (Movie / Series / Anime / Short)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          />
          <select
            value={contentType}
            onChange={(e) => setContentType(e.target.value as ContentKind)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          >
            <option value="movie">Movie / Film</option>
            <option value="web_series">Web Series</option>
            <option value="series">TV Series</option>
            <option value="short_film">Short Film</option>
            <option value="shorts">Shorts / Reels</option>
            <option value="anime">Anime</option>
            <option value="upcoming">Upcoming</option>
            <option value="book">Book / Manga</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Release Year (e.g. 2026)"
            value={releaseYear}
            onChange={(e) => setReleaseYear(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            placeholder="Alternative titles (comma separated)"
            value={altTitles}
            onChange={(e) => setAltTitles(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Regional / native titles (comma separated)"
            value={regionalTitles}
            onChange={(e) => setRegionalTitles(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Character names / aliases"
            value={characterNames}
            onChange={(e) => setCharacterNames(e.target.value)}
            className="rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Protection Mode:</span>
            {(["spoiler_only", "complete_movie_protection"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  mode === m
                    ? "bg-[#7C3AED] text-white"
                    : "border border-[#303451] bg-[#151A2E] text-slate-300"
                }`}
              >
                {m === "spoiler_only" ? "SPOILER-ONLY" : "COMPLETE PROTECTION"}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-bold text-white hover:bg-[#6D28D9]"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Saving..." : "Protect Movie"}
          </button>
        </div>
      </form>

      {/* Search Filter */}
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search personal & global protected movies..."
          value={filterQ}
          onChange={(e) => setFilterQ(e.target.value)}
          className="w-full rounded-xl border border-[#303451] bg-[#0B1020] py-2 pl-9 pr-3 text-sm text-white"
        />
      </div>

      {/* Personal vs Global Movie Lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4">
          <h3 className="text-sm font-bold text-purple-300">
            Personal Movie Blacklist ({filteredPersonal.length})
          </h3>
          {filteredPersonal.length === 0 && (
            <p className="text-xs text-slate-400">
              No personal movies added yet. Your personal list is isolated to your account.
            </p>
          )}
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredPersonal.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#303451] bg-[#151A2E]/90 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-sm text-white">{m.title}</div>
                  <div className="text-slate-400">
                    {m.language} {m.release_year ? `• ${m.release_year}` : ""}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                      PERSONAL BLOCK
                    </span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                      {m.protection_mode === "complete_movie_protection"
                        ? "COMPLETE PROTECTION"
                        : "SPOILER-ONLY"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!userId) return;
                      await updateUserMovieInSupabase(userId, m.id, {
                        protection_mode:
                          m.protection_mode === "spoiler_only"
                            ? "complete_movie_protection"
                            : "spoiler_only",
                      });
                      await onRefresh();
                    }}
                    className="rounded-lg border border-[#303451] px-2 py-1 font-semibold text-slate-200 hover:border-[#A855F7]"
                  >
                    Switch Mode
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!userId) return;
                      await updateUserMovieInSupabase(userId, m.id, { is_active: !m.is_active });
                      await onRefresh();
                    }}
                    className={`rounded-lg px-2 py-1 font-semibold ${
                      m.is_active ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {m.is_active ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!userId) return;
                      await deleteUserMovieInSupabase(userId, m.id);
                      await onRefresh();
                      onNotify(`Unblocked personal movie "${m.title}".`);
                    }}
                    className="text-slate-400 hover:text-rose-400"
                    title="Unblock personal movie"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4" />
            Active Global Movies ({filteredGlobal.length}) — Read-Only
          </h3>
          {filteredGlobal.length === 0 && (
            <p className="text-xs text-slate-400">
              No active global movies published right now.
            </p>
          )}
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredGlobal.map((gm) => (
              <div
                key={gm.id}
                className="rounded-xl border border-amber-500/30 bg-[#151A2E]/90 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-white">{gm.title}</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {gm.is_mandatory ? "MANDATORY GLOBAL" : "GLOBAL BLOCK"}
                  </span>
                </div>
                <div className="text-slate-400 mt-0.5">
                  {gm.language} {gm.release_year ? `• ${gm.release_year}` : ""} • {gm.content_type}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                    {gm.protection_mode === "complete_movie_protection"
                      ? "COMPLETE PROTECTION"
                      : "SPOILER-ONLY"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Personal Platform Preferences */}
      <div className="space-y-3 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#A855F7]" />
          Supported Social & Web Platforms
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {policyBundle.globalPlatforms.map((gp) => {
            const pref = policyBundle.personalPlatformPrefs.find(
              (p) => p.platform_key === gp.platform_key
            );
            const personalOn = pref ? pref.is_enabled : true;
            const lockedOff = !gp.is_globally_enabled;
            const effectiveOn = gp.is_globally_enabled && personalOn;

            return (
              <div
                key={gp.platform_key}
                className={`flex items-center justify-between rounded-xl border p-3 text-xs ${
                  lockedOff
                    ? "border-rose-500/30 bg-rose-950/20 opacity-85"
                    : "border-[#303451] bg-[#151A2E]/90"
                }`}
              >
                <div>
                  <div className="font-bold text-sm text-white">{gp.display_name}</div>
                  <div className="text-[11px] text-slate-400">
                    {lockedOff ? (
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <Lock className="h-3 w-3" /> Disabled Globally by Super Admin
                      </span>
                    ) : gp.is_mandatory ? (
                      <span className="text-amber-300">Mandatory Global Protection</span>
                    ) : effectiveOn ? (
                      <span className="text-emerald-300">PROTECTION ACTIVE</span>
                    ) : (
                      <span className="text-slate-400">PROTECTION DISABLED</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={lockedOff || gp.is_mandatory}
                  onClick={async () => {
                    const msgRes =
                      typeof chrome !== "undefined" && chrome.runtime?.sendMessage
                        ? await new Promise<{ error?: string }>((resolve) => {
                            chrome.runtime.sendMessage(
                              {
                                type: "SET_PLATFORM_ENABLED",
                                payload: { platformKey: gp.platform_key, enabled: !personalOn },
                              },
                              (res) => resolve(res ?? {})
                            );
                          })
                        : {};
                    if (msgRes?.error) {
                      onNotify(msgRes.error);
                    } else if (userId) {
                      try {
                        await setUserPlatformPreferenceInSupabase(
                          userId,
                          gp.platform_key,
                          !personalOn
                        );
                      } catch {
                        // Saved in local policy bundle
                      }
                    }
                    await onRefresh();
                  }}
                  className={`rounded-lg px-2.5 py-1 font-bold ${
                    lockedOff || gp.is_mandatory
                      ? "cursor-not-allowed bg-slate-800 text-slate-400"
                      : effectiveOn
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {lockedOff ? "Locked" : gp.is_mandatory ? "Mandatory" : effectiveOn ? "ON" : "OFF"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Configured Global Website Rules + Optional Website-Level Blocking */}
      <div className="space-y-3 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Configured Website Protection & Optional Site Blocking
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {policyBundle.globalWebsites.map((gw) => {
            const pw = policyBundle.personalWebsitePrefs.find((w) =>
              w.domain.toLowerCase().includes(gw.domain.toLowerCase())
            );
            const mandatoryBlock =
              (policyBundle.globalSettings.mandatory_block_configured_sites || gw.is_mandatory) &&
              gw.default_blocking_enabled;
            const blockingOn = mandatoryBlock
              ? true
              : pw
              ? pw.website_level_block || pw.mode === "block"
              : gw.default_blocking_enabled;

            return (
              <div
                key={gw.id}
                className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#151A2E]/90 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-sm text-white">{gw.display_name}</div>
                  <div className="text-slate-400">
                    {gw.domain} • Scope: {gw.protection_scope}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={mandatoryBlock}
                  onClick={async () => {
                    if (!userId) {
                      onNotify("Sign in required.");
                      return;
                    }
                    await setUserWebsitePreferenceInSupabase(
                      userId,
                      gw.domain,
                      !blockingOn ? "block" : "protect",
                      !blockingOn
                    );
                    await onRefresh();
                  }}
                  className={`rounded-lg px-3 py-1 font-bold ${
                    mandatoryBlock
                      ? "cursor-not-allowed bg-rose-500/20 text-rose-300"
                      : blockingOn
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {mandatoryBlock
                    ? "Mandatory Site Block"
                    : blockingOn
                    ? "Site Block ON"
                    : "Movie-Filter Only"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Protection History + False Positive Reporting */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4">
          <h3 className="text-sm font-bold text-white">Recent Browser Protection History</h3>
          {historyItems.length === 0 && (
            <p className="text-xs text-slate-400">No blocked spoilers logged locally yet.</p>
          )}
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {historyItems.slice(0, 15).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-[#303451] bg-[#151A2E]/80 px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">
                    {item.movieTitle ?? item.domain} ({item.platform})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {item.policySource.toUpperCase()} • {item.protectionMode} • {item.severity}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReportMovie(item.movieTitle ?? "");
                    setReportNotes(`Incorrect block on ${item.domain} (${item.severity})`);
                  }}
                  className="text-[11px] text-purple-300 underline hover:text-white"
                >
                  Report Issue
                </button>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!userId) {
              onNotify("Sign in to submit feedback reports.");
              return;
            }
            await submitFeedbackToSupabase(userId, {
              fingerprint: `manual-${Date.now()}`,
              domain: "extension",
              feedback_type: reportType,
              movie_title: reportMovie || undefined,
              notes: reportNotes,
            });
            setReportMovie("");
            setReportNotes("");
            onNotify("Feedback submitted for Super Admin review.");
          }}
          className="space-y-3 rounded-2xl border border-[#303451] bg-[#0B1020]/50 p-4"
        >
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <Flag className="h-4 w-4 text-[#A855F7]" />
            Report False Positive / Missed Spoiler
          </h3>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as any)}
            className="w-full rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-xs text-white"
          >
            <option value="false_positive">Incorrect Spoiler Detection / Unnecessary Blur</option>
            <option value="false_negative">Missed Spoiler</option>
            <option value="wrong_title">Incorrect Movie Identification</option>
          </select>
          <input
            type="text"
            placeholder="Movie / Show Title (optional)"
            value={reportMovie}
            onChange={(e) => setReportMovie(e.target.value)}
            className="w-full rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-xs text-white"
          />
          <textarea
            required
            rows={2}
            placeholder="Describe what happened..."
            value={reportNotes}
            onChange={(e) => setReportNotes(e.target.value)}
            className="w-full rounded-xl border border-[#303451] bg-[#151A2E] px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white"
          >
            Submit Feedback Report
          </button>
        </form>
      </div>
    </div>
  );
};

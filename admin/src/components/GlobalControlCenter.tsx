import React, { useState } from "react";
import {
  Activity,
  Archive,
  CheckCircle2,
  Film,
  Flag,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  deleteGlobalMovie,
  publishGlobalUpdateRpc,
  reviewDetectionFeedback,
  updateGlobalMovieFlags,
  updateGlobalPlatform,
  updateGlobalProtectionConfig,
  upsertGlobalMovie,
  upsertGlobalWebsite,
  type AdminFeedbackItem,
  type AdminGlobalConfig,
  type AdminGlobalMovie,
  type AdminGlobalPlatform,
  type AdminGlobalWebsite,
  type AdminSyncTelemetryItem,
  type AdminUpdateHistoryItem,
  type LiveExtensionActivityItem,
} from "../services/adminData";

interface Props {
  actorUserId: string;
  movies: AdminGlobalMovie[];
  platforms: AdminGlobalPlatform[];
  websites: AdminGlobalWebsite[];
  config: AdminGlobalConfig | null;
  history: AdminUpdateHistoryItem[];
  syncTelemetry: AdminSyncTelemetryItem[];
  feedback: AdminFeedbackItem[];
  liveActivity: LiveExtensionActivityItem[];
  globalLiveTotals: { pages: number; detected: number; blocked: number };
  onRefresh: () => Promise<void>;
}

export const GlobalControlCenter: React.FC<Props> = ({
  actorUserId,
  movies,
  platforms,
  websites,
  config,
  history,
  syncTelemetry,
  feedback,
  liveActivity,
  globalLiveTotals,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<
    "movies" | "platforms" | "websites" | "config" | "feedback" | "live"
  >("movies");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishSummary, setPublishSummary] = useState("Global protection policy & movie rules update");

  // Movie form
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [originalTitle, setOriginalTitle] = useState("");
  const [altTitles, setAltTitles] = useState("");
  const [regionalTitles, setRegionalTitles] = useState("");
  const [translitTitles, setTranslitTitles] = useState("");
  const [spellingVars, setSpellingVars] = useState("");
  const [characterNames, setCharacterNames] = useState("");
  const [movieAliases, setMovieAliases] = useState("");
  const [language, setLanguage] = useState("English");
  const [releaseYear, setReleaseYear] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [contentType, setContentType] = useState<AdminGlobalMovie["content_type"]>("movie");
  const [protectionMode, setProtectionMode] =
    useState<AdminGlobalMovie["protection_mode"]>("spoiler_only");
  const [isMandatory, setIsMandatory] = useState(false);
  const [movieFilter, setMovieFilter] = useState("");

  // Website form
  const [siteDomain, setSiteDomain] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteScope, setSiteScope] = useState<AdminGlobalWebsite["protection_scope"]>("both");
  const [siteDefaultBlock, setSiteDefaultBlock] = useState(false);
  const [siteMandatory, setSiteMandatory] = useState(false);

  // Feedback filter
  const [feedbackFilter, setFeedbackFilter] = useState<"all" | "pending" | "valid" | "invalid">("all");

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const activeMovies = movies.filter((m) => m.is_active && !m.is_archived);
  const inactiveOrArchived = movies.filter((m) => !m.is_active || m.is_archived);
  const distinctLanguages = new Set(movies.map((m) => m.language)).size;
  const currentVersion = config?.global_version ?? 1;
  const syncedUsersCount = syncTelemetry.filter((s) => s.synced_version >= currentVersion).length;

  const splitCsv = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await upsertGlobalMovie(actorUserId, {
      id: editingId,
      title,
      original_title: originalTitle || null,
      alternative_titles: splitCsv(altTitles),
      regional_titles: splitCsv(regionalTitles),
      transliterated_titles: splitCsv(translitTitles),
      spelling_variations: splitCsv(spellingVars),
      character_names: splitCsv(characterNames),
      movie_aliases: splitCsv(movieAliases),
      language,
      release_year: releaseYear ? Number(releaseYear) : null,
      release_date: releaseDate || null,
      content_type: contentType,
      protection_mode: protectionMode,
      is_mandatory: isMandatory,
    });
    setEditingId(undefined);
    setTitle("");
    setOriginalTitle("");
    setAltTitles("");
    setRegionalTitles("");
    setTranslitTitles("");
    setSpellingVars("");
    setCharacterNames("");
    setMovieAliases("");
    setReleaseYear("");
    setReleaseDate("");
    setIsMandatory(false);
    await onRefresh();
    flash("Global movie record saved. Click 'Publish Global Update' to increment version & push!");
  };

  const handlePublishUpdate = async () => {
    setPublishing(true);
    try {
      const nextVer = await publishGlobalUpdateRpc(publishSummary);
      await onRefresh();
      flash(`Published Global Update v${nextVer} to all connected Anti-Spoilix extensions!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Failed to publish update.");
    } finally {
      setPublishing(false);
    }
  };

  const filteredMovies = movies.filter((m) =>
    `${m.title} ${m.original_title ?? ""} ${m.language} ${m.alternative_titles.join(" ")}`
      .toLowerCase()
      .includes(movieFilter.toLowerCase())
  );

  const filteredFeedback = feedback.filter(
    (f) => feedbackFilter === "all" || f.review_status === feedbackFilter
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      {/* Global Overview & Publish Bar */}
      <div className="rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#A855F7]" />
              Global Control Center (System A)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Dynamic Super Admin controls synchronized to Chrome Extensions via Realtime + Version v
              {currentVersion}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={publishSummary}
              onChange={(e) => setPublishSummary(e.target.value)}
              placeholder="Update changelog summary..."
              className="w-64 rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublishUpdate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-purple-700/30 hover:opacity-95 disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {publishing ? "Publishing..." : `Publish Global Update (v${currentVersion + 1})`}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
            {statusMsg}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Active Global Movies</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-400">{activeMovies.length}</div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Inactive / Archived</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-300">
              {inactiveOrArchived.length}
            </div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Languages</div>
            <div className="mt-1 text-2xl font-extrabold text-purple-300">{distinctLanguages}</div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Global Version</div>
            <div className="mt-1 text-2xl font-extrabold text-amber-300">v{currentVersion}</div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Extensions Synced</div>
            <div className="mt-1 text-2xl font-extrabold text-cyan-300">
              {syncedUsersCount}/{syncTelemetry.length}
            </div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Open Feedback</div>
            <div className="mt-1 text-2xl font-extrabold text-rose-300">
              {feedback.filter((f) => f.review_status === "pending").length}
            </div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Live Pages Scanned</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-300">
              {globalLiveTotals.pages}
            </div>
          </div>
          <div className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3">
            <div className="text-slate-400">Live Spoilers Blocked</div>
            <div className="mt-1 text-2xl font-extrabold text-purple-300">
              {globalLiveTotals.blocked}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["movies", "Global Movies", Film],
            ["live", `Live Extension Feed (${liveActivity.length})`, Activity],
            ["platforms", "Platforms (10)", Globe],
            ["websites", "Configured Websites", ShieldAlert],
            ["config", "Global Config & Sync", Settings],
            ["feedback", "False Positives & Feedback", Flag],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              subTab === id
                ? "bg-[#7C3AED] text-white"
                : "border border-[#303451] bg-[#151A2E] text-slate-300 hover:border-[#A855F7]"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: GLOBAL MOVIES CRUD */}
      {subTab === "movies" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[410px_1fr]">
          <form
            onSubmit={handleSaveMovie}
            className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs"
          >
            <h3 className="text-base font-bold text-white">
              {editingId ? "Edit Global Movie" : "Add Global Movie / Series"}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Movie Title *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="col-span-2 rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Original Title"
                value={originalTitle}
                onChange={(e) => setOriginalTitle(e.target.value)}
                className="col-span-2 rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Language (e.g. Telugu, Hindi)"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
              />
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as AdminGlobalMovie["content_type"])}
                className="rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
              >
                <option value="movie">Movie / Film</option>
                <option value="web_series">Web Series</option>
                <option value="series">TV Series</option>
                <option value="short_film">Short Film</option>
                <option value="shorts">Shorts / Reels</option>
                <option value="anime">Anime</option>
                <option value="upcoming">Upcoming Release</option>
                <option value="book">Book / Manga</option>
              </select>
              <input
                type="number"
                placeholder="Release Year"
                value={releaseYear}
                onChange={(e) => setReleaseYear(e.target.value)}
                className="rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
              />
              <input
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
              />
            </div>

            <input
              type="text"
              placeholder="Alternative titles (comma separated)"
              value={altTitles}
              onChange={(e) => setAltTitles(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Regional titles (native script, comma separated)"
              value={regionalTitles}
              onChange={(e) => setRegionalTitles(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Transliterated titles"
              value={translitTitles}
              onChange={(e) => setTranslitTitles(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Spelling variations"
              value={spellingVars}
              onChange={(e) => setSpellingVars(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Character names & aliases"
              value={characterNames}
              onChange={(e) => setCharacterNames(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Extra aliases / hashtags"
              value={movieAliases}
              onChange={(e) => setMovieAliases(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />

            <select
              value={protectionMode}
              onChange={(e) =>
                setProtectionMode(e.target.value as AdminGlobalMovie["protection_mode"])
              }
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            >
              <option value="spoiler_only">Mode A: Spoiler-Only Protection</option>
              <option value="complete_movie_protection">Mode B: Complete Movie Protection</option>
            </select>

            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="accent-[#7C3AED]"
              />
              Mandatory Global Enforcement (users cannot override)
            </label>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] py-2.5 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                {editingId ? "Update Movie" : "Add Global Movie"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(undefined);
                    setTitle("");
                  }}
                  className="rounded-xl border border-[#303451] px-3 py-2 text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search global movies by title, language, alias..."
                value={movieFilter}
                onChange={(e) => setMovieFilter(e.target.value)}
                className="w-full rounded-xl border border-[#303451] bg-[#0B1020] py-2 pl-9 pr-3 text-sm text-white"
              />
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {filteredMovies.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-white">
                        {m.title}{" "}
                        {m.original_title ? (
                          <span className="text-xs font-normal text-slate-400">
                            ({m.original_title})
                          </span>
                        ) : null}
                      </div>
                      <div className="text-slate-400 mt-0.5">
                        {m.language} {m.release_year ? `• ${m.release_year}` : ""} • {m.content_type}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          {m.is_mandatory ? "MANDATORY GLOBAL" : "GLOBAL BLOCK"}
                        </span>
                        <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                          {m.protection_mode === "complete_movie_protection"
                            ? "COMPLETE PROTECTION"
                            : "SPOILER-ONLY"}
                        </span>
                        {m.is_archived && (
                          <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            ARCHIVED
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setTitle(m.title);
                          setOriginalTitle(m.original_title ?? "");
                          setAltTitles(m.alternative_titles.join(", "));
                          setRegionalTitles(m.regional_titles.join(", "));
                          setTranslitTitles(m.transliterated_titles.join(", "));
                          setSpellingVars(m.spelling_variations.join(", "));
                          setCharacterNames(m.character_names.join(", "));
                          setMovieAliases(m.movie_aliases.join(", "));
                          setLanguage(m.language);
                          setReleaseYear(m.release_year ? String(m.release_year) : "");
                          setReleaseDate(m.release_date ?? "");
                          setContentType(m.content_type);
                          setProtectionMode(m.protection_mode);
                          setIsMandatory(m.is_mandatory);
                        }}
                        className="rounded-lg border border-[#303451] px-2.5 py-1 font-semibold text-slate-200 hover:border-[#A855F7]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateGlobalMovieFlags(m.id, { is_active: !m.is_active }).then(onRefresh)
                        }
                        title={
                          m.is_active
                            ? "Currently blocking for ALL users globally. Click to pause global block."
                            : "Global rule paused. Click to block for ALL users."
                        }
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          m.is_active
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {m.is_active ? "ACTIVE (All Users Blocked)" : "PAUSED (Global Rule Off)"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateGlobalMovieFlags(m.id, {
                            is_archived: !m.is_archived,
                            is_active: m.is_archived ? true : false,
                          }).then(onRefresh)
                        }
                        title="Archive / Unarchive"
                        className="rounded-lg border border-[#303451] p-1.5 text-slate-300 hover:text-amber-300"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteGlobalMovie(m.id).then(onRefresh)}
                        title="Delete permanently"
                        className="rounded-lg border border-[#303451] p-1.5 text-slate-300 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {filteredMovies.length === 0 && (
                <p className="text-sm text-slate-400">
                  No global movie records yet. Add a movie dynamically using the form on the left.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LIVE CHROME EXTENSION STREAM */}
      {subTab === "live" && (
        <div className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Chrome Extension Telemetry Stream (Realtime DB)
            </h3>
            <span className="text-slate-400">
              Detected: {globalLiveTotals.detected} • Blocked: {globalLiveTotals.blocked}
            </span>
          </div>
          {liveActivity.length === 0 ? (
            <p className="text-slate-400">
              Waiting for signed-in Chrome Extensions to browse webpages... Every page scan streams here automatically.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {liveActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3"
                >
                  <div>
                    <div className="font-bold text-sm text-white">
                      {item.domain}{" "}
                      <span className="text-xs font-normal text-purple-300">
                        ({item.user_email})
                      </span>
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {item.item_count} DOM blocks analyzed • {item.spoiler_count} spoilers detected •{" "}
                      {item.blocked_count} blocked ({item.mode})
                    </div>
                  </div>
                  <span className="text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GLOBAL PLATFORM MANAGEMENT */}
      {subTab === "platforms" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {platforms.map((p) => (
            <div
              key={p.platform_key}
              className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-base font-bold text-white">{p.display_name}</div>
                  <div className="text-slate-400">{p.domains.join(", ")}</div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    p.is_globally_enabled
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {p.is_globally_enabled ? "GLOBALLY ENABLED" : "GLOBALLY DISABLED"}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateGlobalPlatform(actorUserId, p.platform_key, {
                      is_globally_enabled: !p.is_globally_enabled,
                    }).then(onRefresh)
                  }
                  className={`rounded-lg px-3 py-1.5 font-bold ${
                    p.is_globally_enabled
                      ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                      : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                  }`}
                >
                  {p.is_globally_enabled ? "Disable Globally" : "Enable Globally"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateGlobalPlatform(actorUserId, p.platform_key, {
                      is_mandatory: !p.is_mandatory,
                    }).then(onRefresh)
                  }
                  className={`rounded-lg px-3 py-1.5 font-bold ${
                    p.is_mandatory
                      ? "bg-amber-500/20 text-amber-300"
                      : "border border-[#303451] text-slate-300"
                  }`}
                >
                  {p.is_mandatory ? "Mandatory ON" : "Optional"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: CONFIGURED WEBSITES MANAGEMENT */}
      {subTab === "websites" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await upsertGlobalWebsite(actorUserId, {
                domain: siteDomain,
                display_name: siteName || siteDomain,
                protection_scope: siteScope,
                default_blocking_enabled: siteDefaultBlock,
                is_mandatory: siteMandatory,
              });
              setSiteDomain("");
              setSiteName("");
              await onRefresh();
              flash("Website configuration saved.");
            }}
            className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs"
          >
            <h3 className="text-base font-bold text-white">Add / Update Configured Domain</h3>
            <input
              type="text"
              required
              placeholder="Domain or token (e.g. site.example)"
              value={siteDomain}
              onChange={(e) => setSiteDomain(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Display Name"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            />
            <select
              value={siteScope}
              onChange={(e) => setSiteScope(e.target.value as AdminGlobalWebsite["protection_scope"])}
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-white"
            >
              <option value="both">Both Movie-Based &amp; Optional Site Block</option>
              <option value="movie_based">Movie-Based Content Protection</option>
              <option value="website_block">Website-Level Block</option>
            </select>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={siteDefaultBlock}
                onChange={(e) => setSiteDefaultBlock(e.target.checked)}
                className="accent-[#7C3AED]"
              />
              Enable Website-Level Block by default
            </label>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={siteMandatory}
                onChange={(e) => setSiteMandatory(e.target.checked)}
                className="accent-[#7C3AED]"
              />
              Mandatory Global Website Policy
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#7C3AED] py-2.5 font-bold text-white"
            >
              Save Website Rule
            </button>
          </form>

          <div className="space-y-2.5 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs">
            {websites.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">{w.display_name}</div>
                  <div className="text-slate-400">
                    {w.domain} • Scope: {w.protection_scope} • Default Block:{" "}
                    {w.default_blocking_enabled ? "YES" : "NO"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void upsertGlobalWebsite(actorUserId, {
                        ...w,
                        default_blocking_enabled: !w.default_blocking_enabled,
                      }).then(onRefresh)
                    }
                    className={`rounded-lg px-2.5 py-1 font-bold ${
                      w.default_blocking_enabled
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {w.default_blocking_enabled ? "Site Block ON" : "Movie-Based Only"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void upsertGlobalWebsite(actorUserId, {
                        ...w,
                        is_active: !w.is_active,
                      }).then(onRefresh)
                    }
                    className={`rounded-lg px-2.5 py-1 font-bold ${
                      w.is_active
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {w.is_active ? "Active" : "Paused"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: GLOBAL CONFIG & SYNC HISTORY */}
      {subTab === "config" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {config && (
            <div className="space-y-4 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs">
              <h3 className="text-base font-bold text-white">Global Default &amp; Mandatory Rules</h3>
              <label className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#0B1020]/60 p-3">
                <span>Global Spoiler Detection Master Switch</span>
                <input
                  type="checkbox"
                  checked={config.global_spoiler_detection}
                  onChange={(e) =>
                    void updateGlobalProtectionConfig(actorUserId, {
                      global_spoiler_detection: e.target.checked,
                    }).then(onRefresh)
                  }
                  className="accent-[#7C3AED]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#0B1020]/60 p-3">
                <span>Mandatory Enforce Active Global Movies</span>
                <input
                  type="checkbox"
                  checked={config.mandatory_enforce_global_movies}
                  onChange={(e) =>
                    void updateGlobalProtectionConfig(actorUserId, {
                      mandatory_enforce_global_movies: e.target.checked,
                    }).then(onRefresh)
                  }
                  className="accent-[#7C3AED]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#0B1020]/60 p-3">
                <span>Mandatory Complete Movie Protection Globally</span>
                <input
                  type="checkbox"
                  checked={config.mandatory_enforce_complete_mode}
                  onChange={(e) =>
                    void updateGlobalProtectionConfig(actorUserId, {
                      mandatory_enforce_complete_mode: e.target.checked,
                    }).then(onRefresh)
                  }
                  className="accent-[#7C3AED]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#0B1020]/60 p-3">
                <span>Default Mode</span>
                <select
                  value={config.default_protection_mode}
                  onChange={(e) =>
                    void updateGlobalProtectionConfig(actorUserId, {
                      default_protection_mode: e.target.value as any,
                    }).then(onRefresh)
                  }
                  className="rounded-lg border border-[#303451] bg-[#151A2E] px-2.5 py-1 text-white"
                >
                  <option value="spoiler_only">Spoiler-Only</option>
                  <option value="complete_movie_protection">Complete Movie Protection</option>
                </select>
              </label>
            </div>
          )}

          <div className="space-y-4 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-cyan-400" />
              Global Publish History ({history.length})
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-[#303451] bg-[#0B1020]/60 p-3"
                >
                  <div className="flex justify-between font-bold text-purple-300">
                    <span>Version v{h.version_number}</span>
                    <span className="text-slate-400">
                      {new Date(h.published_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-200">{h.change_summary}</div>
                </div>
              ))}
              {history.length === 0 && (
                <p className="text-slate-400">No published version history yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FALSE POSITIVES & FEEDBACK REVIEW */}
      {subTab === "feedback" && (
        <div className="space-y-4 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-white">
              False Positive &amp; Accuracy Feedback Reports
            </h3>
            <div className="flex gap-1.5">
              {(["all", "pending", "valid", "invalid"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFeedbackFilter(st)}
                  className={`rounded-lg px-3 py-1 font-bold capitalize ${
                    feedbackFilter === st
                      ? "bg-[#7C3AED] text-white"
                      : "border border-[#303451] text-slate-300"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredFeedback.map((fb) => (
              <div
                key={fb.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#303451] bg-[#0B1020]/70 p-3.5"
              >
                <div>
                  <div className="font-bold text-sm text-white">
                    {fb.feedback_type.toUpperCase()} • {fb.movie_title ?? fb.domain}
                  </div>
                  <div className="text-slate-400 mt-0.5">{fb.notes || "No notes provided"}</div>
                  <div className="text-[11px] text-purple-300 mt-1">
                    Status: {fb.review_status} • {new Date(fb.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void reviewDetectionFeedback(
                        actorUserId,
                        fb.id,
                        "valid",
                        "Confirmed valid false-positive feedback by Super Admin"
                      ).then(onRefresh)
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 font-bold text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Valid
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void reviewDetectionFeedback(
                        actorUserId,
                        fb.id,
                        "invalid",
                        "Marked invalid / prediction was accurate"
                      ).then(onRefresh)
                    }
                    className="rounded-lg bg-rose-500/20 px-3 py-1.5 font-bold text-rose-300"
                  >
                    Mark Invalid
                  </button>
                </div>
              </div>
            ))}
            {filteredFeedback.length === 0 && (
              <p className="text-slate-400">No feedback reports matching this filter.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

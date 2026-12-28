import React, { useCallback, useEffect, useState } from "react";
import type {
  ContentKind,
  ExtensionSyncState,
  MovieProtectionMode,
  SensitivityLevel,
  TwoWayPolicyBundle,
  WatchlistEntry,
} from "@anti-spoilix/shared";
import {
  ArrowLeft,
  BarChart3,
  BookmarkCheck,
  Check,
  Film,
  Info,
  ListFilter,
  Lock,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { handleExtensionMessage } from "../background/message-handler";
import { BrandShieldLogo } from "../components/BrandLogo";
import {
  addWatchlistApi,
  fetchAnalyticsOverviewApi,
  fetchSuggestionsApi,
  fetchWatchlistApi,
  loginAccount,
  registerAccount,
  removeWatchlistApi,
  searchCatalogApi,
  updateProgressApi,
  type CatalogSearchItem,
} from "../services/api.service";
import {
  addSpoilerInSupabase,
  addUserMovieInSupabase,
  addWatchlistToSupabase,
  deleteUserMovieInSupabase,
  fetchSupabaseSyncBundle,
  isSupabaseConfigured,
  removeWatchlistFromSupabase,
  searchCatalogInSupabase,
  setUserWebsitePreferenceInSupabase,
  subscribeToUserRealtime,
  supabaseSignIn,
  supabaseSignOut,
  supabaseSignUp,
  updateProgressInSupabase,
  updateUserMovieInSupabase,
} from "../services/supabase.service";
import {
  DEFAULT_POLICY_BUNDLE,
  DEFAULT_SYNC_STATE,
  saveTwoWayPolicyBundle,
} from "../storage/policy-storage";
import { clearDecisionCache } from "../storage/cache-storage";
import { saveExtensionSettings } from "../storage/settings-storage";
import type { AIStatusState, ExtensionSettings, LocalProtectionStats } from "../types";

interface StatusSnapshot {
  settings: ExtensionSettings;
  stats: LocalProtectionStats;
  policyBundle?: TwoWayPolicyBundle;
  syncState?: ExtensionSyncState;
  backendReachable: boolean;
  currentDomain: string;
  isCurrentSiteProtected: boolean;
}

async function queryStatus(): Promise<StatusSnapshot | null> {
  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res: StatusSnapshot) => {
        resolve(res ?? null);
      });
    });
  }
  return (await handleExtensionMessage({ type: "GET_STATUS" })) as StatusSnapshot;
}

async function sendAction<T>(type: string, payload?: unknown): Promise<T | null> {
  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type, payload }, (res: T) => resolve(res ?? null));
    });
  }
  return (await handleExtensionMessage({ type: type as never, payload })) as T;
}

export const Popup: React.FC = () => {
  const [snapshot, setSnapshot] = useState<StatusSnapshot | null>(null);
  const [view, setView] = useState<"dashboard" | "movies" | "watchlist">("dashboard");
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [movieTitle, setMovieTitle] = useState("");
  const [movieLang, setMovieLang] = useState("English");
  const [movieType, setMovieType] = useState<ContentKind>("movie");
  const [movieMode, setMovieMode] = useState<MovieProtectionMode>("complete_movie_protection");
  const [movieMsg, setMovieMsg] = useState<string | null>(null);
  const [cloudStats, setCloudStats] = useState<{
    spoilers_detected: number;
    spoilers_blocked: number;
    pages_protected: number;
  } | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<CatalogSearchItem[]>([]);
  const [searchPlaceholder, setSearchPlaceholder] = useState("Search movies, series, or anime...");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [spoilerKw, setSpoilerKw] = useState("");
  const [spoilerMovie, setSpoilerMovie] = useState("");
  const [spoilerSavedMsg, setSpoilerSavedMsg] = useState<string | null>(null);
  const [savingProgressId, setSavingProgressId] = useState<string | null>(null);

  const loadRemoteUserState = useCallback(async (snap: StatusSnapshot) => {
    if (!snap.settings.authToken && !snap.settings.userId) {
      setWatchlist([]);
      setCloudStats(null);
      return;
    }

    if (snap.settings.userId && isSupabaseConfigured()) {
      try {
        const bundle = await fetchSupabaseSyncBundle(snap.settings.userId);
        if (bundle) {
          setWatchlist(bundle.watchlist);
          setCloudStats(bundle.cloudStats);
          if (bundle.watchlist.length > 0) {
            setSearchPlaceholder(
              `Search catalog (${bundle.watchlist
                .slice(0, 2)
                .map((w) => w.title)
                .join(", ")})...`
            );
          }
          await saveExtensionSettings(bundle.settingsPatch);
          await saveTwoWayPolicyBundle(bundle.twoWayPatch);
        }
      } catch {
        // Ignore transient Supabase read errors
      }
      return;
    }

    if (!snap.settings.authToken) return;
    try {
      const [wl, ov, sugg] = await Promise.all([
        fetchWatchlistApi(snap.settings.apiBaseUrl, snap.settings.authToken),
        fetchAnalyticsOverviewApi(snap.settings.apiBaseUrl, snap.settings.authToken),
        fetchSuggestionsApi(snap.settings.apiBaseUrl, snap.settings.authToken),
      ]);
      if (!snap.settings.userId || !isSupabaseConfigured()) {
        setWatchlist(wl);
      }
      setCloudStats(ov);
      if (sugg.suggested_titles?.length) {
        setSearchPlaceholder(`Search catalog (${sugg.suggested_titles.slice(0, 2).join(", ")})...`);
      }
    } catch {
      // Offline — keep Supabase / local stats
    }
  }, []);

  const refresh = useCallback(async () => {
    const data = await queryStatus();
    if (data) {
      setSnapshot(data);
      await loadRemoteUserState(data);
    }
  }, [loadRemoteUserState]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const uid = snapshot?.settings.userId;
    if (!uid || !isSupabaseConfigured()) return;
    return subscribeToUserRealtime(uid, () => {
      void fetchSupabaseSyncBundle(uid).then(async (bundle) => {
        if (!bundle) return;
        setWatchlist(bundle.watchlist);
        await saveExtensionSettings(bundle.settingsPatch);
        const snap = await queryStatus();
        if (snap) setSnapshot(snap);
      });
    });
  }, [snapshot?.settings.userId]);

  if (!snapshot) {
    return (
      <div className="flex h-[440px] w-[400px] items-center justify-center bg-[#0B1020] text-sm text-slate-400">
        Loading Anti-Spoilix...
      </div>
    );
  }

  const { settings, stats, currentDomain, isCurrentSiteProtected } = snapshot;
  const isDark = settings.theme !== "light";

  const toggleGlobal = async () => {
    const nextEnabled = !settings.enabled;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            settings: { ...prev.settings, enabled: nextEnabled },
            stats: { ...prev.stats, aiStatus: nextEnabled ? "local_fallback" : "paused" },
          }
        : prev
    );
    await sendAction("SET_ENABLED", { enabled: nextEnabled });
    await refresh();
  };

  const changeSensitivity = async (sensitivity: SensitivityLevel) => {
    setSnapshot((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, sensitivity } } : prev
    );
    await sendAction("SET_SENSITIVITY", { sensitivity });
    await refresh();
  };

  const openOptionsTab = (tab: string) => {
    const base =
      typeof chrome !== "undefined" && chrome.runtime?.getURL
        ? chrome.runtime.getURL(`options.html?tab=${tab}`)
        : `options.html?tab=${tab}`;
    if (typeof chrome !== "undefined" && chrome.tabs?.create) {
      void chrome.tabs.create({ url: base });
    } else {
      window.open(base, "_blank");
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      if (isSupabaseConfigured()) {
        const res =
          authMode === "login"
            ? await supabaseSignIn(email, password)
            : await supabaseSignUp(email, password, displayName);
        if (res.confirmationRequired || !res.accessToken) {
          setAuthError("Check your email inbox to confirm your account, then sign in.");
          return;
        }
        await saveExtensionSettings({
          userId: res.userId,
          authToken: res.accessToken,
          userEmail: res.email,
          displayName: res.displayName,
          userRole: res.role,
        });
      } else {
        const res =
          authMode === "login"
            ? await loginAccount(settings.apiBaseUrl, email, password)
            : await registerAccount(settings.apiBaseUrl, email, password, displayName);
        await saveExtensionSettings({
          userId: res.user.id,
          authToken: res.tokens.access_token,
          userEmail: res.user.email,
          displayName: res.user.display_name,
        });
      }
      setPassword("");
      await sendAction("SYNC_SETTINGS");
      await refresh();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const handleSignOut = async () => {
    await supabaseSignOut();
    await saveExtensionSettings({
      userId: null,
      authToken: null,
      userEmail: null,
      displayName: null,
      custom_keywords: [],
      protected_websites: [],
    });
    setWatchlist([]);
    setCloudStats(null);
    await refresh();
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.authToken && !settings.userId) return;
    try {
      if (settings.authToken) {
        const rows = await searchCatalogApi(settings.apiBaseUrl, settings.authToken, searchQ);
        setSearchResults(rows);
        return;
      }
    } catch {
      // Fallback to direct Supabase catalog query if backend rejects/unreachable
    }
    const supaRows = await searchCatalogInSupabase(searchQ);
    setSearchResults(supaRows);
  };

  const trackTitle = async (item: CatalogSearchItem) => {
    if (!settings.authToken && !settings.userId) return;
    if (settings.userId && isSupabaseConfigured()) {
      await addWatchlistToSupabase(settings.userId, item.id);
    } else if (settings.authToken) {
      await addWatchlistApi(settings.apiBaseUrl, settings.authToken, item.id, item.media_type);
    }
    await refresh();
  };

  const stepProgress = async (
    entry: WatchlistEntry,
    season: number,
    episode: number,
    completed: boolean
  ) => {
    if ((!settings.authToken && !settings.userId) || savingProgressId === entry.content_id) return;
    setSavingProgressId(entry.content_id);
    const nextSeason = Math.max(1, season);
    const nextEpisode = Math.max(0, episode);
    setWatchlist((prev) =>
      prev.map((w) =>
        w.id === entry.id
          ? {
              ...w,
              current_season: nextSeason,
              current_episode: nextEpisode,
              is_completed: completed,
              status: completed ? "completed" : "watching",
            }
          : w
      )
    );
    const progressPayload = {
      current_season: nextSeason,
      current_episode: nextEpisode,
      is_completed: completed,
      status: completed ? "completed" : "watching",
    };
    try {
      if (settings.userId && isSupabaseConfigured()) {
        await updateProgressInSupabase(settings.userId, entry.content_id, progressPayload);
      } else if (settings.authToken) {
        await updateProgressApi(settings.apiBaseUrl, settings.authToken, entry.content_id, progressPayload);
      }
      await clearDecisionCache();
      await refresh();
    } finally {
      setSavingProgressId(null);
    }
  };

  const detectedCount = cloudStats
    ? Math.max(cloudStats.spoilers_detected, stats.spoilersDetected)
    : stats.spoilersDetected;
  const protectedCount = cloudStats
    ? Math.max(cloudStats.spoilers_blocked, stats.spoilersBlocked)
    : stats.spoilersBlocked;

  const statusMeta: Record<AIStatusState, { label: string; dot: string }> = {
    cloud_ai_active: {
      label: `Context AI Active${stats.modelVersion ? ` • v${stats.modelVersion}` : ""}`,
      dot: "bg-[#22C55E]",
    },
    local_fallback: {
      label: settings.authToken ? "Backend Offline • Local Fallback" : "Local Fallback • Sign in for AI",
      dot: "bg-[#F59E0B]",
    },
    paused: {
      label: "Protection Paused",
      dot: "bg-slate-400",
    },
  };

  const activeProtection = settings.enabled && isCurrentSiteProtected;

  return (
    <div
      className={`w-[400px] p-4 transition-colors ${
        isDark
          ? "bg-[radial-gradient(circle_at_top,rgba(124,58,237,0.22),transparent_55%)] bg-[#0B1020] text-white"
          : "bg-slate-50 text-slate-900"
      }`}
    >
      {/* Panel 1 Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandShieldLogo size={36} />
          <div>
            <h1 className="text-base font-extrabold tracking-wide">ANTI-SPOILIX</h1>
            <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Context-Aware AI Protection
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Open settings"
          onClick={() => openOptionsTab("general")}
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
            isDark
              ? "border-[#303451] bg-[#151A2E]/80 text-slate-300 hover:border-[#A855F7] hover:text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-[#7C3AED]"
          }`}
        >
          <Settings className="h-4.5 w-4.5" />
        </button>
      </div>

      {view === "dashboard" ? (
        <div className="mt-3.5 space-y-3.5">
          {/* Cosmic Shield Hero */}
          <div className="relative flex flex-col items-center py-2 text-center">
            <div className="pointer-events-none absolute inset-x-10 top-1 h-24 rounded-full bg-[#7C3AED]/20 blur-2xl" />
            <BrandShieldLogo size={72} showCheck={activeProtection} />
            <div
              className={`mt-2 text-xl font-extrabold tracking-wider ${
                activeProtection
                  ? "text-[#22C55E]"
                  : settings.enabled
                    ? "text-[#F59E0B]"
                    : "text-slate-400"
              }`}
            >
              {activeProtection ? "PROTECTION ACTIVE" : settings.enabled ? "SITE PAUSED" : "PROTECTION DISABLED"}
            </div>
            <div className={`text-xs ${isDark ? "text-slate-300" : "text-slate-600"}`}>
              {activeProtection
                ? "✓ Global + Personal policies active"
                : `Protection paused on ${currentDomain}`}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#303451]/70 bg-[#151A2E]/60 px-2.5 py-0.5 text-[11px] text-slate-300">
                <span className={`h-2 w-2 rounded-full ${statusMeta[stats.aiStatus].dot}`} />
                <span>{statusMeta[stats.aiStatus].label}</span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await sendAction("SYNC_SETTINGS");
                  await refresh();
                }}
                title="Sync latest Global Policies"
                className="inline-flex items-center gap-1 rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200 hover:bg-purple-500/25"
              >
                <RefreshCw className="h-3 w-3" />
                Global v{(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalSettings.global_version}
                {" • "}
                {(snapshot.syncState ?? DEFAULT_SYNC_STATE).syncStatus === "synced" ? "Synced" : "Cached"}
              </button>
              {settings.userId ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Live: {settings.displayName ?? settings.userEmail}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setView("watchlist")}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  Connect Account →
                </button>
              )}
            </div>
          </div>

          {/* Protection Enabled Switch Pill */}
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
              isDark
                ? "border-[#303451] bg-[#151A2E]/85"
                : "border-slate-200 bg-white shadow-sm"
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={settings.enabled}
                aria-label="Toggle spoiler protection"
                onClick={() => void toggleGlobal()}
                className={`relative h-6 w-11 rounded-full transition ${
                  settings.enabled ? "bg-[#22C55E]" : "bg-slate-600"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                    settings.enabled ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
              <span className="text-sm font-semibold">
                {settings.enabled ? "Protection Enabled" : "Protection Disabled"}
              </span>
            </div>
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                settings.enabled ? "bg-[#22C55E]" : "bg-slate-500"
              }`}
            />
          </div>

          {/* Spoilers Detected & Protected Content Card */}
          <div
            className={`space-y-2.5 rounded-2xl border px-4 py-3 ${
              isDark
                ? "border-[#303451] bg-[#151A2E]/85"
                : "border-slate-200 bg-white shadow-sm"
            }`}
          >
            <div className="flex items-center justify-between text-sm">
              <span className={`flex items-center gap-2 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                <BarChart3 className="h-4 w-4 text-[#A855F7]" />
                Spoilers Detected
              </span>
              <span className="text-base font-bold">{detectedCount}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className={`flex items-center gap-2 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                Protected Content
              </span>
              <span className="text-base font-bold">{protectedCount}</span>
            </div>
          </div>

          {/* Detection Sensitivity Segmented Control */}
          <div
            className={`rounded-2xl border p-3.5 ${
              isDark
                ? "border-[#303451] bg-[#151A2E]/85"
                : "border-slate-200 bg-white shadow-sm"
            }`}
          >
            <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold">
              <span>Detection Sensitivity</span>
              <span title="Controls ML probability threshold for blurring spoilers">
                <Info className="h-3.5 w-3.5 text-slate-400" />
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0B1020]/50 p-1">
              {(["low", "medium", "high"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => void changeSensitivity(lvl)}
                  className={`rounded-lg py-1.5 text-sm font-semibold capitalize transition ${
                    settings.sensitivity === lvl
                      ? "bg-[#7C3AED] text-white shadow shadow-[#7C3AED]/40"
                      : isDark
                        ? "text-slate-300 hover:text-white"
                        : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Action Buttons (Movies, History, Whitelist, Watchlist) */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setView("movies")}
              className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                isDark
                  ? "border-[#303451] bg-[#151A2E]/90 text-slate-200 hover:border-[#7C3AED]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#7C3AED]"
              }`}
            >
              <Film className="h-3.5 w-3.5 text-[#A855F7]" /> Movies
            </button>
            <button
              type="button"
              onClick={() => openOptionsTab("history")}
              className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                isDark
                  ? "border-[#303451] bg-[#151A2E]/90 text-slate-200 hover:border-[#7C3AED]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#7C3AED]"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#A855F7]" /> History
            </button>
            <button
              type="button"
              onClick={() => openOptionsTab("websites")}
              className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                isDark
                  ? "border-[#303451] bg-[#151A2E]/90 text-slate-200 hover:border-[#7C3AED]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#7C3AED]"
              }`}
            >
              <ListFilter className="h-3.5 w-3.5 text-[#A855F7]" /> Sites
            </button>
            <button
              type="button"
              onClick={() => setView("watchlist")}
              className="flex items-center justify-center gap-1 rounded-xl bg-[#7C3AED] py-2.5 text-xs font-semibold text-white shadow shadow-[#7C3AED]/30 hover:bg-[#6D28D9]"
            >
              <BookmarkCheck className="h-3.5 w-3.5" /> Lists
            </button>
          </div>
        </div>
      ) : view === "movies" ? (
        <div className="mt-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView("dashboard")}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A855F7] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Shield
            </button>
            <button
              type="button"
              onClick={() => openOptionsTab("movies")}
              className="text-xs font-semibold text-slate-300 underline hover:text-white"
            >
              Full Manager →
            </button>
          </div>

          <div className="max-h-[380px] space-y-3 overflow-y-auto pr-0.5">
            {settings.userId ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!settings.userId || !movieTitle.trim()) return;
                  try {
                    await addUserMovieInSupabase(settings.userId, {
                      title: movieTitle.trim(),
                      language: movieLang,
                      content_type: movieType,
                      protection_mode: movieMode,
                    });
                    setMovieTitle("");
                    setMovieMsg("Personal movie protected!");
                    setTimeout(() => setMovieMsg(null), 2500);
                    await sendAction("SYNC_SETTINGS");
                    await refresh();
                  } catch (err) {
                    setMovieMsg(err instanceof Error ? err.message : "Failed to add movie");
                  }
                }}
                className="space-y-2 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-3"
              >
                <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                  <span>Add Personal Movie</span>
                  <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px]">
                    PERSONAL BLOCK
                  </span>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Movie title..."
                  value={movieTitle}
                  onChange={(e) => setMovieTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#303451] bg-[#0B1020] px-2.5 py-1.5 text-xs text-white"
                />
                <div className="flex gap-1.5">
                  <select
                    value={movieType}
                    onChange={(e) => setMovieType(e.target.value as ContentKind)}
                    className="w-1/3 rounded-lg border border-[#303451] bg-[#0B1020] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="movie">Movie</option>
                    <option value="web_series">Web Series</option>
                    <option value="series">TV Series</option>
                    <option value="short_film">Short Film</option>
                    <option value="shorts">Shorts</option>
                    <option value="anime">Anime</option>
                    <option value="upcoming">Upcoming</option>
                  </select>
                  <select
                    value={movieLang}
                    onChange={(e) => setMovieLang(e.target.value)}
                    className="w-1/3 rounded-lg border border-[#303451] bg-[#0B1020] px-2 py-1.5 text-xs text-white"
                  >
                    {["English", "Telugu", "Hindi", "Tamil", "Malayalam", "Korean", "Other"].map(
                      (l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      )
                    )}
                  </select>
                  <select
                    value={movieMode}
                    onChange={(e) => setMovieMode(e.target.value as MovieProtectionMode)}
                    className="w-1/3 rounded-lg border border-[#303451] bg-[#0B1020] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="complete_movie_protection">Complete</option>
                    <option value="spoiler_only">Spoiler-Only</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-emerald-400">{movieMsg ?? ""}</span>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#7C3AED] px-3 py-1 text-xs font-bold text-white"
                  >
                    + Protect
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl border border-[#303451] bg-[#151A2E]/80 p-3 text-xs text-slate-300">
                Sign in via the <strong>Lists</strong> tab to manage personal movies and platforms. Global movies still protect automatically!
              </div>
            )}

            {/* Personal Movies */}
            <div className="space-y-1.5 rounded-2xl border border-[#303451] bg-[#151A2E]/75 p-3">
              <div className="text-xs font-bold text-purple-300">
                Personal Movies ({(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).personalMovies.length})
              </div>
              {(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).personalMovies.map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-center justify-between rounded-lg bg-[#0B1020]/80 px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{pm.title}</div>
                    <div className="text-[10px] text-slate-400">
                      {pm.protection_mode === "complete_movie_protection"
                        ? "COMPLETE PROTECTION"
                        : "SPOILER-ONLY"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!settings.userId) return;
                        await updateUserMovieInSupabase(settings.userId, pm.id, {
                          is_active: !pm.is_active,
                        });
                        await sendAction("SYNC_SETTINGS");
                        await refresh();
                      }}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        pm.is_active ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {pm.is_active ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!settings.userId) return;
                        await deleteUserMovieInSupabase(settings.userId, pm.id);
                        await sendAction("SYNC_SETTINGS");
                        await refresh();
                      }}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Active Global Movies (Read-Only) */}
            <div className="space-y-1.5 rounded-2xl border border-amber-500/30 bg-[#151A2E]/75 p-3">
              <div className="text-xs font-bold text-amber-300">
                Global Movies ({(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalMovies.length}) • Read-Only
              </div>
              {(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalMovies.slice(0, 6).map((gm) => (
                <div
                  key={gm.id}
                  className="flex items-center justify-between rounded-lg bg-[#0B1020]/80 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-semibold text-white">{gm.title}</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    GLOBAL BLOCK
                  </span>
                </div>
              ))}
            </div>

            {/* Platform Toggles */}
            <div className="space-y-1.5 rounded-2xl border border-[#303451] bg-[#151A2E]/75 p-3">
              <div className="text-xs font-bold text-slate-200">Social Platforms</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalPlatforms.map((gp) => {
                  const pref = (snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).personalPlatformPrefs.find(
                    (p) => p.platform_key === gp.platform_key
                  );
                  const personalOn = pref ? pref.is_enabled : true;
                  const lockedOff = !gp.is_globally_enabled;
                  return (
                    <button
                      key={gp.platform_key}
                      type="button"
                      disabled={lockedOff || gp.is_mandatory}
                      onClick={async () => {
                        await sendAction("SET_PLATFORM_ENABLED", {
                          platformKey: gp.platform_key,
                          enabled: !personalOn,
                        });
                        await refresh();
                      }}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-[11px] ${
                        lockedOff
                          ? "cursor-not-allowed border-rose-500/30 bg-rose-950/30 text-rose-300"
                          : personalOn
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-[#303451] bg-[#0B1020] text-slate-400"
                      }`}
                    >
                      <span className="truncate">{gp.display_name}</span>
                      {lockedOff ? (
                        <Lock className="h-3 w-3 shrink-0" />
                      ) : (
                        <span className="font-bold">{personalOn ? "ON" : "OFF"}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Movie Sites Quick Controls (MovieRulz, iBomma, Wikipedia, etc.) */}
            <div className="space-y-1.5 rounded-2xl border border-[#303451] bg-[#151A2E]/75 p-3">
              <div className="text-xs font-bold text-slate-200">
                Movie Websites (Wiki / MovieRulz / iBomma)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalWebsites.map((gw) => {
                  const pw = (snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).personalWebsitePrefs.find(
                    (w) => w.domain.toLowerCase().includes(gw.domain.toLowerCase())
                  );
                  const mandatory =
                    (snapshot.policyBundle ?? DEFAULT_POLICY_BUNDLE).globalSettings
                      .mandatory_block_configured_sites || gw.is_mandatory;
                  const blockOn =
                    mandatory && gw.default_blocking_enabled
                      ? true
                      : pw
                      ? pw.website_level_block || pw.mode === "strict" || pw.mode === "block"
                      : gw.default_blocking_enabled;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      disabled={(mandatory && gw.default_blocking_enabled) || !settings.userId}
                      onClick={async () => {
                        if (!settings.userId) return;
                        await setUserWebsitePreferenceInSupabase(
                          settings.userId,
                          gw.domain,
                          !blockOn ? "strict" : "protect",
                          !blockOn
                        );
                        await sendAction("SYNC_SETTINGS");
                        await refresh();
                      }}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-[11px] ${
                        blockOn
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                          : "border-[#303451] bg-[#0B1020] text-slate-300"
                      }`}
                    >
                      <span className="truncate">{gw.domain}</span>
                      <span className="font-bold">{blockOn ? "BLOCK" : "FILTER"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Personalized Watchlist & Progress View inside Popup */
        <div className="mt-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView("dashboard")}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A855F7] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Shield
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>
                {settings.displayName ?? settings.userEmail ?? "Not signed in"}
                {settings.userId ? ` (${settings.userRole})` : ""}
              </span>
              {(settings.authToken || settings.userId) && (
                <button
                  type="button"
                  title="Sign Out"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1 rounded-md border border-[#303451] px-2 py-0.5 text-slate-300 hover:border-[#EF4444] hover:text-[#EF4444]"
                >
                  <LogOut className="h-3 w-3" /> Sign Out
                </button>
              )}
            </div>
          </div>

          {!settings.authToken ? (
            <form
              onSubmit={handleAuth}
              className="space-y-3 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">
                  {authMode === "login" ? "Sign in for Context AI" : "Create Account"}
                </span>
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
                  className="text-xs font-medium text-[#A855F7] hover:underline"
                >
                  {authMode === "login" ? "Register" : "Sign In"}
                </button>
              </div>
              {authError && (
                <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-xs text-[#EF4444]">
                  {authError}
                </div>
              )}
              {authMode === "register" && (
                <input
                  type="text"
                  required
                  placeholder="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
                />
              )}
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#7C3AED] py-2.5 text-sm font-semibold text-white"
              >
                {authMode === "login" ? "Sign In & Connect AI" : "Create Account"}
              </button>
            </form>
          ) : (
            <div className="max-h-[360px] space-y-3 overflow-y-auto pr-0.5">
              <form onSubmit={runSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-xl border border-[#303451] bg-[#151A2E] py-2 pl-9 pr-3 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                >
                  Find
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!settings.userId || !spoilerKw.trim() || !spoilerMovie.trim()) return;
                  await addSpoilerInSupabase(settings.userId, spoilerKw, spoilerMovie);
                  setSpoilerKw("");
                  setSpoilerMovie("");
                  setSpoilerSavedMsg("Spoiler keyword shared in Realtime!");
                  setTimeout(() => setSpoilerSavedMsg(null), 3000);
                  await refresh();
                }}
                className="space-y-1.5 rounded-xl border border-[#303451] bg-[#151A2E]/75 p-2.5"
              >
                <div className="text-xs font-semibold text-[#A855F7]">
                  Add Spoiler (Blocks Keyword via Realtime)
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    value={spoilerKw}
                    onChange={(e) => setSpoilerKw(e.target.value)}
                    placeholder="Keyword (e.g. Kattappa)"
                    className="w-1/2 rounded-lg border border-[#303451] bg-[#0B1020] px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    required
                    value={spoilerMovie}
                    onChange={(e) => setSpoilerMovie(e.target.value)}
                    placeholder="Movie / Show"
                    className="w-1/2 rounded-lg border border-[#303451] bg-[#0B1020] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#22C55E]">{spoilerSavedMsg ?? ""}</span>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#7C3AED] px-3 py-1 text-xs font-semibold text-white"
                  >
                    Block Spoiler
                  </button>
                </div>
              </form>

              {searchResults.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#303451] bg-[#151A2E]/75 p-2.5">
                  {searchResults.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#0B1020]/70 px-3 py-2 text-sm"
                    >
                      <span className="truncate font-medium">
                        {item.title}{" "}
                        <span className="text-xs text-[#A855F7]">({item.media_type})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void trackTitle(item)}
                        className="shrink-0 rounded-lg bg-[#7C3AED] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        + Track
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {watchlist.map((entry) => {
                const isSaving = savingProgressId === entry.content_id;
                return (
                <div
                  key={entry.id}
                  data-syncing={isSaving ? "true" : "false"}
                  className="rounded-xl border border-[#303451] bg-[#151A2E]/85 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{entry.title}</span>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        const doRemove =
                          settings.userId && isSupabaseConfigured()
                            ? removeWatchlistFromSupabase(settings.userId, entry.id)
                            : removeWatchlistApi(settings.apiBaseUrl, settings.authToken!, entry.id);
                        void doRemove.then(() => refresh());
                      }}
                      className="text-slate-400 hover:text-[#EF4444] disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1">
                        <span className="font-medium text-slate-300">S{entry.current_season}</span>
                        <button
                          type="button"
                          disabled={isSaving}
                          aria-label="Previous season"
                          onClick={() =>
                            void stepProgress(
                              entry,
                              entry.current_season - 1,
                              entry.current_episode,
                              false
                            )
                          }
                          className="rounded border border-[#303451] p-1 disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          aria-label="Next season"
                          onClick={() =>
                            void stepProgress(entry, entry.current_season + 1, 0, false)
                          }
                          className="rounded border border-[#303451] p-1 disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-medium text-slate-300">E{entry.current_episode}</span>
                        <button
                          type="button"
                          disabled={isSaving}
                          aria-label="Previous episode"
                          onClick={() =>
                            void stepProgress(
                              entry,
                              entry.current_season,
                              entry.current_episode - 1,
                              false
                            )
                          }
                          className="rounded border border-[#303451] p-1 disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          aria-label="Next episode"
                          onClick={() =>
                            void stepProgress(
                              entry,
                              entry.current_season,
                              entry.current_episode + 1,
                              false
                            )
                          }
                          className="rounded border border-[#303451] p-1 disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void stepProgress(
                          entry,
                          entry.current_season,
                          entry.current_episode,
                          !entry.is_completed
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-40 ${
                        entry.is_completed
                          ? "bg-[#22C55E]/20 text-[#22C55E]"
                          : "border border-[#303451] text-slate-300"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {entry.is_completed ? "Done" : "Mark Done"}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

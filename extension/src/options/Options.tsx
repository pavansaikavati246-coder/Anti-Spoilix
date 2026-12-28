import React, { useCallback, useEffect, useState } from "react";
import type {
  ExtensionSyncState,
  SensitivityLevel,
  TwoWayPolicyBundle,
  WatchlistEntry,
} from "@anti-spoilix/shared";
import {
  BarChart3,
  BookmarkCheck,
  Brain,
  Check,
  Film,
  Globe,
  Home,
  Info,
  Lock,
  LogOut,
  Minus,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sun,
  Tag,
  Trash2,
} from "lucide-react";
import { BrandShieldLogo } from "../components/BrandLogo";
import {
  addWatchlistApi,
  eraseMyCloudData,
  expandDatasetWithGeminiApi,
  fetchAnalyticsOverviewApi,
  fetchDailyAnalyticsApi,
  fetchDatasetSamplesApi,
  fetchDatasetStatsApi,
  fetchDetectionHistoryApi,
  fetchPublicStatsApi,
  fetchSuggestionsApi,
  fetchWatchlistApi,
  loginAccount,
  postFeedback,
  probeBackendModelHealth,
  pushRemoteProtectionRules,
  registerAccount,
  removeWatchlistApi,
  searchCatalogApi,
  updateProgressApi,
  type CatalogSearchItem,
  type DatasetSampleItem,
  type DatasetStats,
} from "../services/api.service";
import {
  addSpoilerInSupabase,
  addWatchlistToSupabase,
  fetchSupabaseSyncBundle,
  isSupabaseConfigured,
  removeWatchlistFromSupabase,
  searchCatalogInSupabase,
  subscribeToUserRealtime,
  supabaseSignIn,
  supabaseSignOut,
  supabaseSignUp,
  syncSettingsToSupabase,
  updateProgressInSupabase,
  updateUserProfileInSupabase,
} from "../services/supabase.service";
import { extractSyncPayload } from "../services/protection.service";
import { clearDecisionCache } from "../storage/cache-storage";
import {
  DEFAULT_POLICY_BUNDLE,
  DEFAULT_SYNC_STATE,
  loadProtectionHistory,
  loadSyncState,
  loadTwoWayPolicyBundle,
  saveSyncState,
  saveTwoWayPolicyBundle,
  type ProtectionHistoryItem,
} from "../storage/policy-storage";
import { MoviesPlatformsPanel } from "./components/MoviesPlatformsPanel";
import { PlatformDiagnosticsCard } from "./components/PlatformDiagnosticsCard";
import {
  DEFAULT_SETTINGS,
  loadExtensionSettings,
  loadProtectionStats,
  saveExtensionSettings,
} from "../storage/settings-storage";
import type { ExtensionSettings, LocalProtectionStats } from "../types";

type TabId =
  | "general"
  | "movies"
  | "ai"
  | "categories"
  | "websites"
  | "watchlist"
  | "history"
  | "privacy"
  | "appearance"
  | "about";

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "general", label: "General", icon: Home },
  { id: "movies", label: "Movies & Platforms", icon: Film },
  { id: "ai", label: "AI Detection", icon: Brain },
  { id: "categories", label: "Spoiler Categories", icon: Tag },
  { id: "websites", label: "Website Management", icon: Globe },
  { id: "watchlist", label: "Watchlist & Progress", icon: BookmarkCheck },
  { id: "history", label: "History & Analytics", icon: BarChart3 },
  { id: "privacy", label: "Profile & Privacy", icon: Lock },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "about", label: "About", icon: Info },
];

const SPOILER_CATEGORIES = [
  { id: "character_death", label: "Character Deaths" },
  { id: "plot_twist", label: "Plot Twists" },
  { id: "ending_revelation", label: "Ending Revelations" },
  { id: "identity_revelation", label: "Identity Revelations" },
  { id: "episode_revelation", label: "Episode Revelations" },
];

function initialTabFromUrl(): TabId {
  const param = new URLSearchParams(window.location.search).get("tab") as TabId | null;
  if (param && NAV_ITEMS.some((n) => n.id === param)) return param;
  return "general";
}

export const Options: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>(initialTabFromUrl);
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [localStats, setLocalStats] = useState<LocalProtectionStats | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Inputs
  const [newKeyword, setNewKeyword] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [siteTab, setSiteTab] = useState<"protected" | "excluded">("protected");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [registerName, setRegisterName] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [profileDisplayName, setProfileDisplayName] = useState("");
  const [profileLang, setProfileLang] = useState("en");
  const [profileBio, setProfileBio] = useState("");
  const [spoilerKeyword, setSpoilerKeyword] = useState("");
  const [spoilerMovie, setSpoilerMovie] = useState("");
  const [suggestedKw, setSuggestedKw] = useState("");
  const [suggestedDom, setSuggestedDom] = useState("");

  // Dynamic Watchlist & Analytics
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [catalogQ, setCatalogQ] = useState("");
  const [catalogResults, setCatalogResults] = useState<CatalogSearchItem[]>([]);
  const [daysRange, setDaysRange] = useState<7 | 30>(30);
  const [overview, setOverview] = useState<{
    pages_protected: number;
    items_analyzed: number;
    spoilers_detected: number;
    spoilers_blocked: number;
    supported_websites_count: number;
    category_breakdown: Record<string, number>;
  } | null>(null);
  const [daily, setDaily] = useState<
    Array<{ date: string; spoilers_detected: number; spoilers_blocked: number }>
  >([]);
  const [history, setHistory] = useState<
    Array<{
      id: string;
      domain: string;
      severity: string;
      category: string;
      confidence: number;
      action_taken: string;
      reason: string;
      created_at: string;
    }>
  >([]);
  const [publicStats, setPublicStats] = useState<{
    model_version: string | null;
    model_algorithm: string | null;
    test_accuracy: number | null;
    test_f1: number | null;
    catalog_titles: number;
  } | null>(null);
  const [healthInfo, setHealthInfo] = useState<{
    reachable: boolean;
    model_loaded: boolean;
    model_version: string | null;
    algorithm: string | null;
  } | null>(null);
  const [datasetStats, setDatasetStats] = useState<DatasetStats | null>(null);
  const [datasetSamples, setDatasetSamples] = useState<DatasetSampleItem[]>([]);
  const [expandTopic, setExpandTopic] = useState("");
  const [expandingDataset, setExpandingDataset] = useState(false);
  const [policyBundle, setPolicyBundle] = useState<TwoWayPolicyBundle>(DEFAULT_POLICY_BUNDLE);
  const [syncState, setSyncState] = useState<ExtensionSyncState>(DEFAULT_SYNC_STATE);
  const [localHistoryItems, setLocalHistoryItems] = useState<ProtectionHistoryItem[]>([]);

  const loadDynamicData = useCallback(
    async (loaded: ExtensionSettings, days: number) => {
      const [h, statsLocal, cachedBundle, cachedSync, localHist] = await Promise.all([
        probeBackendModelHealth(loaded.apiBaseUrl),
        loadProtectionStats(),
        loadTwoWayPolicyBundle(),
        loadSyncState(),
        loadProtectionHistory(),
      ]);
      setHealthInfo(h);
      setLocalStats(statsLocal);
      setPolicyBundle(cachedBundle);
      setSyncState(cachedSync);
      setLocalHistoryItems(localHist);

      try {
        const [pub, dsStats] = await Promise.all([
          fetchPublicStatsApi(loaded.apiBaseUrl),
          fetchDatasetStatsApi(loaded.apiBaseUrl),
        ]);
        setPublicStats(pub);
        setDatasetStats(dsStats);
      } catch {
        // Offline
      }

      if (loaded.userId && isSupabaseConfigured()) {
        try {
          const bundle = await fetchSupabaseSyncBundle(loaded.userId);
          if (bundle) {
            setWatchlist(bundle.watchlist);
            setOverview((prev) =>
              prev ?? {
                pages_protected: bundle.cloudStats.pages_protected,
                items_analyzed: 0,
                spoilers_detected: bundle.cloudStats.spoilers_detected,
                spoilers_blocked: bundle.cloudStats.spoilers_blocked,
                supported_websites_count: bundle.settingsPatch.protected_websites?.length ?? 0,
                category_breakdown: {},
              }
            );
            const merged = { ...loaded, ...bundle.settingsPatch };
            setSettings(merged);
            setProfileDisplayName(merged.displayName ?? "");
            setProfileLang(merged.preferredLanguage ?? "en");
            setProfileBio(merged.bio ?? "");
            await saveExtensionSettings(bundle.settingsPatch);
            const savedTwoWay = await saveTwoWayPolicyBundle(bundle.twoWayPatch);
            setPolicyBundle(savedTwoWay);
            const updatedSync = await saveSyncState({
              globalVersion: savedTwoWay.globalSettings.global_version,
              lastSyncedAt: new Date().toISOString(),
              syncStatus: "synced",
              lastError: null,
            });
            setSyncState(updatedSync);
          }
        } catch {
          // Ignore transient Supabase read failure
        }
      }

      if (!loaded.authToken) return;
      try {
        const [sugg, ov, dly, hist, wl, dsSamples] = await Promise.all([
          fetchSuggestionsApi(loaded.apiBaseUrl, loaded.authToken),
          fetchAnalyticsOverviewApi(loaded.apiBaseUrl, loaded.authToken),
          fetchDailyAnalyticsApi(loaded.apiBaseUrl, loaded.authToken, days),
          fetchDetectionHistoryApi(loaded.apiBaseUrl, loaded.authToken, 30),
          fetchWatchlistApi(loaded.apiBaseUrl, loaded.authToken),
          fetchDatasetSamplesApi(loaded.apiBaseUrl, loaded.authToken, 12),
        ]);
        if (sugg.suggested_keyword) setSuggestedKw(sugg.suggested_keyword);
        if (sugg.suggested_domain) setSuggestedDom(sugg.suggested_domain);
        if (sugg.suggested_titles?.length) {
          setExpandTopic((prev) => prev || sugg.suggested_titles[0]);
        }
        setOverview(ov);
        setDaily(dly);
        setHistory(hist);
        if (!loaded.userId || !isSupabaseConfigured()) {
          setWatchlist(wl);
        }
        setDatasetSamples(dsSamples);
      } catch {
        // Backend unreachable
      }
    },
    []
  );

  useEffect(() => {
    void loadExtensionSettings().then(async (loaded) => {
      setSettings(loaded);
      setProfileDisplayName(loaded.displayName ?? "");
      setProfileLang(loaded.preferredLanguage ?? "en");
      setProfileBio(loaded.bio ?? "");
      await loadDynamicData(loaded, daysRange);
    });
  }, [daysRange, loadDynamicData]);

  useEffect(() => {
    if (!settings.userId || !isSupabaseConfigured()) return;
    const uid = settings.userId;
    return subscribeToUserRealtime(uid, () => {
      void fetchSupabaseSyncBundle(uid).then(async (bundle) => {
        if (!bundle) return;
        setWatchlist(bundle.watchlist);
        await saveExtensionSettings(bundle.settingsPatch);
        const savedTwoWay = await saveTwoWayPolicyBundle(bundle.twoWayPatch);
        setPolicyBundle(savedTwoWay);
        const loaded = await loadExtensionSettings();
        setSettings(loaded);
        setProfileDisplayName(loaded.displayName ?? "");
        setProfileLang(loaded.preferredLanguage ?? "en");
        setProfileBio(loaded.bio ?? "");
      });
    });
  }, [settings.userId]);

  const notify = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 3000);
  };

  const persist = async (next: ExtensionSettings) => {
    setSettings(next);
    await saveExtensionSettings(next);
    let syncedToSupabase = false;
    if (next.userId && isSupabaseConfigured()) {
      try {
        await syncSettingsToSupabase(next.userId, next);
        syncedToSupabase = true;
      } catch {
        // Continue to backend fallback
      }
    }
    if (next.authToken) {
      try {
        await pushRemoteProtectionRules(
          next.apiBaseUrl,
          next.authToken,
          extractSyncPayload(next)
        );
        notify(
          syncedToSupabase
            ? "Changes saved and synced live to Supabase + Backend."
            : "Changes saved and synced to Anti-Spoilix backend."
        );
      } catch {
        notify(
          syncedToSupabase
            ? "Synced to Supabase (AI backend offline — local fallback active)."
            : "Saved locally (backend offline — will sync later)."
        );
      }
    } else {
      notify("Changes saved locally in Chrome Storage.");
    }
  };

  const resetDefaults = async () => {
    const reset: ExtensionSettings = {
      ...DEFAULT_SETTINGS,
      userId: settings.userId,
      authToken: settings.authToken,
      userEmail: settings.userEmail,
      displayName: settings.displayName,
    };
    await persist(reset);
  };

  const signInAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let updated: ExtensionSettings;
      if (isSupabaseConfigured()) {
        const data =
          authMode === "login"
            ? await supabaseSignIn(loginEmail, loginPassword)
            : await supabaseSignUp(loginEmail, loginPassword, registerName);
        if (data.confirmationRequired || !data.accessToken) {
          notify("Check your email inbox to confirm your Supabase account, then sign in.");
          return;
        }
        updated = {
          ...settings,
          userId: data.userId,
          authToken: data.accessToken,
          userEmail: data.email,
          displayName: data.displayName,
          userRole: data.role,
        };
      } else {
        const data =
          authMode === "login"
            ? await loginAccount(settings.apiBaseUrl, loginEmail, loginPassword)
            : await registerAccount(settings.apiBaseUrl, loginEmail, loginPassword, registerName);
        updated = {
          ...settings,
          userId: data.user.id,
          authToken: data.tokens.access_token,
          userEmail: data.user.email,
          displayName: data.user.display_name,
        };
      }
      setLoginPassword("");
      setSettings(updated);
      await saveExtensionSettings(updated);
      await loadDynamicData(updated, daysRange);
      notify("Signed in and synchronized with Supabase.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const signOutAccount = async () => {
    await supabaseSignOut();
    const cleared: ExtensionSettings = {
      ...settings,
      userId: null,
      authToken: null,
      userEmail: null,
      displayName: null,
      custom_keywords: [],
      protected_websites: [],
      globalBlocklist: [],
    };
    setWatchlist([]);
    setHistory([]);
    setOverview(null);
    setSettings(cleared);
    await saveExtensionSettings(cleared);
    notify("Signed out.");
  };

  const isDark = settings.theme !== "light";
  const cardCls = isDark
    ? "rounded-2xl border border-[#303451] bg-[#151A2E]/85 backdrop-blur-md"
    : "rounded-2xl border border-slate-200 bg-white shadow-sm";
  const inputCls = isDark
    ? "rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
    : "rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900";

  // Website Whitelist split lists (Panel 4)
  const protectedSites = settings.protected_websites.filter((w) => w.mode !== "allowlist");
  const excludedSites = settings.protected_websites.filter((w) => w.mode === "allowlist");
  const visibleSites = siteTab === "protected" ? protectedSites : excludedSites;

  // Panel 5 live analytics values
  const totalDetected = overview
    ? Math.max(overview.spoilers_detected, localStats?.spoilersDetected ?? 0)
    : (localStats?.spoilersDetected ?? 0);
  const totalProtected = overview
    ? Math.max(overview.spoilers_blocked, localStats?.spoilersBlocked ?? 0)
    : (localStats?.spoilersBlocked ?? 0);
  const modelAccuracyPct =
    publicStats?.test_accuracy !== null && publicStats?.test_accuracy !== undefined
      ? `${(publicStats.test_accuracy * 100).toFixed(1)}%`
      : healthInfo?.model_loaded
        ? "Active"
        : "Offline";
  const supportedWebsitesCount = overview?.supported_websites_count ?? settings.protected_websites.length;

  const catEntries = Object.entries(overview?.category_breakdown ?? {});
  const catTotal = catEntries.reduce((acc, [, v]) => acc + v, 0);

  // Build SVG smooth polyline coordinates for daily detection activity
  const chartPoints = (() => {
    const series = daily.length > 0 ? daily : [{ date: "Today", spoilers_detected: totalDetected, spoilers_blocked: totalProtected }];
    const maxVal = Math.max(...series.map((d) => d.spoilers_detected), 5);
    const width = 460;
    const height = 140;
    return series.map((pt, idx) => {
      const x = series.length === 1 ? width / 2 : (idx / (series.length - 1)) * (width - 24) + 12;
      const y = height - 16 - (pt.spoilers_detected / maxVal) * (height - 34);
      return { x, y, label: pt.date.slice(5), value: pt.spoilers_detected };
    });
  })();

  const pathD = chartPoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  const areaD =
    chartPoints.length > 0
      ? `${pathD} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} 135 L ${chartPoints[0].x.toFixed(1)} 135 Z`
      : "";

  return (
    <div
      className={`min-h-screen px-4 py-6 sm:px-8 ${
        isDark
          ? "bg-[radial-gradient(circle_at_top_left,rgba(124,58,237,0.18),transparent_40%)] bg-[#0B1020] text-white"
          : "bg-slate-100 text-slate-900"
      }`}
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Panel 3 Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#303451]/60 pb-4">
          <div className="flex items-center gap-3">
            <BrandShieldLogo size={42} />
            <div>
              <h1 className="text-2xl font-extrabold tracking-wide">ANTI-SPOILIX</h1>
              <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Customize your protection experience
              </p>
            </div>
          </div>
          {savedBanner && (
            <div className="flex items-center gap-1.5 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/15 px-3.5 py-2 text-sm font-medium text-[#22C55E]">
              <Check className="h-3.5 w-3.5" /> {savedBanner}
            </div>
          )}
        </header>

        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* Sidebar */}
          <aside className={`${cardCls} h-fit p-3`}>
            <nav className="space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                    activeTab === id
                      ? "bg-[#7C3AED] text-white shadow shadow-[#7C3AED]/30"
                      : isDark
                        ? "text-slate-300 hover:bg-[#303451]/40"
                        : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>

          {/* Main Content Panel */}
          <main className={`${cardCls} p-6`}>
            {activeTab === "general" && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold">General Settings</h2>

                <div className="flex items-center justify-between gap-4 border-b border-[#303451]/50 pb-4">
                  <div>
                    <div className="text-base font-semibold">Enable Anti-Spoiler Protection</div>
                    <div className="text-sm text-slate-400">
                      Automatically detect and hide spoilers across supported websites.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.enabled}
                    onClick={() => void persist({ ...settings, enabled: !settings.enabled })}
                    className={`relative h-6 w-11 rounded-full transition ${
                      settings.enabled ? "bg-[#7C3AED]" : "bg-slate-600"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                        settings.enabled ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-[#303451]/50 pb-4">
                  <div>
                    <div className="text-base font-semibold">Show Notification</div>
                    <div className="text-sm text-slate-400">
                      Display warning badges and detection alerts when a spoiler is hidden.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.showWarningBadge}
                    onClick={() =>
                      void persist({ ...settings, showWarningBadge: !settings.showWarningBadge })
                    }
                    className={`relative h-6 w-11 rounded-full transition ${
                      settings.showWarningBadge ? "bg-[#7C3AED]" : "bg-slate-600"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                        settings.showWarningBadge ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-[#303451]/50 pb-4">
                  <div className="text-base font-semibold">Default Sensitivity Level</div>
                  <select
                    value={settings.sensitivity}
                    onChange={(e) =>
                      void persist({
                        ...settings,
                        sensitivity: e.target.value as SensitivityLevel,
                      })
                    }
                    className={`${inputCls} w-40`}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div>
                  <div className="mb-2.5 text-base font-semibold">Theme</div>
                  <div className="grid max-w-sm grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => void persist({ ...settings, theme: "dark" })}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold ${
                        isDark
                          ? "border-[#A855F7] bg-[#7C3AED]/25 text-white"
                          : "border-slate-300 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <Moon className="h-4 w-4" /> Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => void persist({ ...settings, theme: "light" })}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold ${
                        !isDark
                          ? "border-[#7C3AED] bg-[#7C3AED]/15 text-[#7C3AED]"
                          : "border-[#303451] bg-[#0B1020]/60 text-slate-300"
                      }`}
                    >
                      <Sun className="h-4 w-4" /> Light
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void resetDefaults()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#303451] px-4 py-2 text-sm font-semibold text-slate-300 hover:border-[#A855F7]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset to Default
                  </button>
                  <button
                    type="button"
                    onClick={() => void persist(settings)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-5 py-2 text-sm font-semibold text-white shadow shadow-[#7C3AED]/30"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Changes
                  </button>
                </div>
              </div>
            )}

            {activeTab === "ai" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold">AI / NLP Engine & Account Sync</h2>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-semibold ${
                      healthInfo?.reachable && healthInfo?.model_loaded
                        ? "bg-[#22C55E]/20 text-[#22C55E]"
                        : "bg-[#F59E0B]/20 text-[#F59E0B]"
                    }`}
                  >
                    {healthInfo?.reachable && healthInfo?.model_loaded
                      ? `Online (${healthInfo.algorithm ?? "ML"} v${healthInfo.model_version ?? "1.0"})`
                      : "Backend Offline — Local Fallback Active"}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block text-slate-400">FastAPI Backend API URL</span>
                    <input
                      type="url"
                      value={settings.apiBaseUrl}
                      onChange={(e) => setSettings({ ...settings, apiBaseUrl: e.target.value })}
                      onBlur={() => void persist(settings)}
                      className={`${inputCls} w-full`}
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm">
                    <span>Use Local Fallback When Offline</span>
                    <input
                      type="checkbox"
                      checked={settings.use_local_fallback}
                      onChange={(e) =>
                        void persist({ ...settings, use_local_fallback: e.target.checked })
                      }
                      className="accent-[#7C3AED]"
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm">
                    <span>Protect Untracked Series Spoilers</span>
                    <input
                      type="checkbox"
                      checked={settings.protect_untracked_spoilers}
                      onChange={(e) =>
                        void persist({ ...settings, protect_untracked_spoilers: e.target.checked })
                      }
                      className="accent-[#7C3AED]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm">
                    <span>Strict Rewatch Mode (Hide Completed Shows)</span>
                    <input
                      type="checkbox"
                      checked={settings.strict_rewatch_mode}
                      onChange={(e) =>
                        void persist({ ...settings, strict_rewatch_mode: e.target.checked })
                      }
                      className="accent-[#7C3AED]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm sm:col-span-2">
                    <span>
                      Auto-Update Movie Metadata &amp; Releases{" "}
                      {settings.lastMetadataRefreshAt
                        ? `(last: ${new Date(settings.lastMetadataRefreshAt).toLocaleTimeString()})`
                        : ""}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.autoUpdateMovieMetadata}
                      onChange={(e) =>
                        void persist({ ...settings, autoUpdateMovieMetadata: e.target.checked })
                      }
                      className="accent-[#7C3AED]"
                    />
                  </label>
                </div>

                {!settings.authToken ? (
                  <form
                    onSubmit={signInAccount}
                    className="space-y-3 border-t border-[#303451]/60 pt-4"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold">
                        {authMode === "login" ? "Sign In with Supabase" : "Create Supabase Account"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
                        className="text-xs font-semibold text-[#A855F7] hover:underline"
                      >
                        {authMode === "login" ? "Need an account? Register" : "Already have an account? Sign In"}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {authMode === "register" && (
                        <input
                          type="text"
                          required
                          value={registerName}
                          onChange={(e) => setRegisterName(e.target.value)}
                          placeholder="Display name"
                          className={inputCls}
                        />
                      )}
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Account email"
                        className={inputCls}
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Password"
                        className={inputCls}
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                      >
                        {authMode === "login" ? "Sign In & Sync" : "Register & Sync"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between border-t border-[#303451]/60 pt-4 text-sm">
                    <span>
                      Signed in as <strong>{settings.displayName ?? settings.userEmail}</strong> ({settings.userEmail})
                    </span>
                    <button
                      type="button"
                      onClick={() => void signOutAccount()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#303451] px-3 py-1.5 text-slate-300 hover:border-[#EF4444] hover:text-[#EF4444]"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                )}

                <div className="space-y-4 border-t border-[#303451]/60 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold">Infinite Live Dataset &amp; Gemini AI</h3>
                      <p className="text-sm text-slate-400">
                        New spoilers encountered while browsing are automatically deduplicated and saved to PostgreSQL.
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        datasetStats?.gemini_configured
                          ? "bg-[#22C55E]/20 text-[#22C55E]"
                          : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {datasetStats?.gemini_configured
                        ? `Gemini Active (${datasetStats.gemini_model})`
                        : "Gemini Optional Key Not Set"}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-[#303451]/70 p-3">
                      <div className="text-xs text-slate-400">Total DB Samples</div>
                      <div className="text-xl font-bold text-white">
                        {datasetStats?.total_samples ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#303451]/70 p-3">
                      <div className="text-xs text-slate-400">Live Captured</div>
                      <div className="text-xl font-bold text-[#A855F7]">
                        {datasetStats?.live_captured_samples ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#303451]/70 p-3">
                      <div className="text-xs text-slate-400">Gemini Verified/Gen</div>
                      <div className="text-xl font-bold text-[#22C55E]">
                        {datasetStats?.gemini_samples ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#303451]/70 p-3">
                      <div className="text-xs text-slate-400">Verified Total</div>
                      <div className="text-xl font-bold text-white">
                        {datasetStats?.verified_samples ?? 0}
                      </div>
                    </div>
                  </div>

                  {settings.authToken && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={expandTopic}
                          onChange={(e) => setExpandTopic(e.target.value)}
                          placeholder="Movie / Series / Anime topic for Gemini expansion..."
                          className={`${inputCls} flex-1 min-w-[220px]`}
                        />
                        <button
                          type="button"
                          disabled={expandingDataset}
                          onClick={async () => {
                            if (!settings.authToken) return;
                            setExpandingDataset(true);
                            try {
                              const res = await expandDatasetWithGeminiApi(
                                settings.apiBaseUrl,
                                settings.authToken,
                                {
                                  topic: expandTopic.trim() || "Latest Movies and Series",
                                  languages: ["en", "hi", "hi-Latn", "te", "ta", "ml"],
                                  count: 8,
                                }
                              );
                              await loadDynamicData(settings, daysRange);
                              notify(
                                res.used_gemini
                                  ? `Gemini added ${res.inserted_count} new samples (total: ${res.total_samples})`
                                  : "Gemini API key not configured on backend."
                              );
                            } catch (err) {
                              notify(err instanceof Error ? err.message : "Dataset expansion failed");
                            } finally {
                              setExpandingDataset(false);
                            }
                          }}
                          className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {expandingDataset ? "Generating..." : "Expand Dataset with Gemini"}
                        </button>
                      </div>

                      {datasetSamples.length > 0 && (
                        <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-[#303451]/70 p-3">
                          {datasetSamples.map((s) => (
                            <div
                              key={s.id}
                              className="flex flex-col gap-1 border-b border-[#303451]/40 pb-2 last:border-b-0 last:pb-0"
                            >
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="rounded bg-[#7C3AED]/20 px-2 py-0.5 font-semibold text-[#A855F7]">
                                  {s.label}
                                </span>
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                                  {s.language}
                                </span>
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                                  {s.source}
                                </span>
                                {s.content_title && (
                                  <span className="text-slate-400">{s.content_title}</span>
                                )}
                              </div>
                              <div className="text-sm text-slate-200">{s.text}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "categories" && (
              <div className="space-y-5">
                <h2 className="text-xl font-bold">Spoiler Categories & Custom Keywords</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {SPOILER_CATEGORIES.map((cat) => {
                    const enabled = !settings.disabledCategories.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm font-medium"
                      >
                        <span>{cat.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const nextDisabled = e.target.checked
                              ? settings.disabledCategories.filter((c) => c !== cat.id)
                              : [...settings.disabledCategories, cat.id];
                            void persist({ ...settings, disabledCategories: nextDisabled });
                          }}
                          className="accent-[#7C3AED]"
                        />
                      </label>
                    );
                  })}
                </div>

                <div className="space-y-3 border-t border-[#303451]/60 pt-4">
                  <div className="text-base font-semibold">Custom Spoiler Keywords</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newKeyword}
                      onChange={(e) => setNewKeyword(e.target.value)}
                      placeholder={
                        suggestedKw
                          ? `Add keyword (from watchlist: ${suggestedKw})`
                          : "Add custom keyword or character name..."
                      }
                      className={`${inputCls} flex-1`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newKeyword.trim();
                        if (!clean) return;
                        setNewKeyword("");
                        void persist({
                          ...settings,
                          custom_keywords: [
                            ...settings.custom_keywords.filter(
                              (k) => k.keyword.toLowerCase() !== clean.toLowerCase()
                            ),
                            { keyword: clean, is_regex: false },
                          ],
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {settings.custom_keywords.map((k) => (
                      <span
                        key={k.keyword}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#303451] px-3 py-1 text-sm"
                      >
                        {k.keyword}
                        <button
                          type="button"
                          onClick={() =>
                            void persist({
                              ...settings,
                              custom_keywords: settings.custom_keywords.filter(
                                (c) => c.keyword !== k.keyword
                              ),
                            })
                          }
                        >
                          <Trash2 className="h-3 w-3 text-slate-400 hover:text-[#EF4444]" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {settings.userId && isSupabaseConfigured() && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!settings.userId || !spoilerKeyword.trim() || !spoilerMovie.trim()) return;
                      await addSpoilerInSupabase(settings.userId, spoilerKeyword, spoilerMovie);
                      setSpoilerKeyword("");
                      setSpoilerMovie("");
                      await loadDynamicData(settings, daysRange);
                      notify("Spoiler added to Supabase & broadcast via Realtime!");
                    }}
                    className="space-y-3 border-t border-[#303451]/60 pt-4"
                  >
                    <div className="text-base font-semibold">
                      Add Spoiler with Keyword &amp; Movie (Realtime Cross-User Shield)
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input
                        type="text"
                        required
                        value={spoilerKeyword}
                        onChange={(e) => setSpoilerKeyword(e.target.value)}
                        placeholder="Spoiler keyword (e.g. Kattappa)"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        required
                        value={spoilerMovie}
                        onChange={(e) => setSpoilerMovie(e.target.value)}
                        placeholder="Movie / Series (e.g. Baahubali)"
                        className={inputCls}
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                      >
                        Add Spoiler
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {activeTab === "websites" && (
              /* Panel 4: Website Whitelist & Protected Websites */
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold">Website Whitelist & Management</h2>
                  <p className="text-sm text-slate-400">
                    Manage websites where Anti-Spoilix protection applies.
                  </p>
                </div>

                <div className="grid grid-cols-2 rounded-xl border border-[#303451] bg-[#0B1020]/60 p-1">
                  <button
                    type="button"
                    onClick={() => setSiteTab("protected")}
                    className={`rounded-lg py-2 text-sm font-semibold transition ${
                      siteTab === "protected" ? "bg-[#7C3AED] text-white" : "text-slate-300"
                    }`}
                  >
                    ✓ Protected Websites ({protectedSites.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSiteTab("excluded")}
                    className={`rounded-lg py-2 text-sm font-semibold transition ${
                      siteTab === "excluded" ? "bg-[#7C3AED] text-white" : "text-slate-300"
                    }`}
                  >
                    − Excluded Websites ({excludedSites.length})
                  </button>
                </div>

                <div className="space-y-2">
                  {visibleSites.map((w) => {
                    const isProtected = w.mode !== "allowlist";
                    return (
                      <div
                        key={w.domain}
                        className="flex items-center justify-between rounded-xl border border-[#303451]/70 bg-[#0B1020]/50 px-4 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <Globe className="h-4 w-4 text-[#A855F7]" />
                          <span className="font-semibold">{w.domain}</span>
                          <span className="rounded bg-[#7C3AED]/20 px-2 py-0.5 text-xs text-[#A855F7]">
                            {w.mode}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isProtected}
                            onClick={() => {
                              const nextMode: "protect" | "allowlist" = isProtected
                                ? "allowlist"
                                : "protect";
                              void persist({
                                ...settings,
                                protected_websites: settings.protected_websites.map((item) =>
                                  item.domain === w.domain ? { ...item, mode: nextMode } : item
                                ),
                              });
                            }}
                            className={`relative h-5 w-9 rounded-full transition ${
                              isProtected ? "bg-[#7C3AED]" : "bg-slate-600"
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                                isProtected ? "left-[18px]" : "left-0.5"
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${w.domain}`}
                            onClick={() =>
                              void persist({
                                ...settings,
                                protected_websites: settings.protected_websites.filter(
                                  (item) => item.domain !== w.domain
                                ),
                              })
                            }
                            className="text-slate-400 hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {visibleSites.length === 0 && (
                    <div className="rounded-xl border border-dashed border-[#303451] p-5 text-center text-sm text-slate-400">
                      No custom {siteTab} websites configured yet. Add a domain below.
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    placeholder={
                      suggestedDom
                        ? `Add Website (e.g. ${suggestedDom})`
                        : "Add Website domain..."
                    }
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newDomain
                        .trim()
                        .toLowerCase()
                        .replace(/^https?:\/\//, "")
                        .replace(/^www\./, "");
                      if (!clean) return;
                      setNewDomain("");
                      const mode = siteTab === "protected" ? "protect" : "allowlist";
                      void persist({
                        ...settings,
                        protected_websites: [
                          ...settings.protected_websites.filter((w) => w.domain !== clean),
                          { domain: clean, mode },
                        ],
                      });
                    }}
                    className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                  >
                    Add
                  </button>
                </div>

                <PlatformDiagnosticsCard
                  apiBaseUrl={settings.apiBaseUrl}
                  onNotify={notify}
                />
              </div>
            )}

            {activeTab === "watchlist" && (
              <div className="space-y-5">
                <h2 className="text-xl font-bold">Watchlist & Viewing Progress</h2>
                {!settings.authToken ? (
                  <p className="text-sm text-slate-400">
                    Sign in under the AI Detection tab or Popup Watchlist tab to sync your personal
                    movies and TV series progress.
                  </p>
                ) : (
                  <>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          const rows = await searchCatalogApi(
                            settings.apiBaseUrl,
                            settings.authToken!,
                            catalogQ
                          );
                          setCatalogResults(rows);
                        } catch {
                          const supaRows = await searchCatalogInSupabase(catalogQ);
                          setCatalogResults(supaRows);
                        }
                      }}
                      className="flex gap-2"
                    >
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={catalogQ}
                          onChange={(e) => setCatalogQ(e.target.value)}
                          placeholder="Search live TMDB / TVMaze / iTunes catalog..."
                          className={`${inputCls} w-full pl-9`}
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                      >
                        Search
                      </button>
                    </form>

                    {catalogResults.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {catalogResults.slice(0, 6).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-xl border border-[#303451] bg-[#0B1020]/50 p-3 text-sm"
                          >
                            <div>
                              <div className="font-semibold">{item.title}</div>
                              <div className="text-xs text-[#A855F7]">
                                {item.media_type} • {item.metadata_source}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (settings.userId && isSupabaseConfigured()) {
                                  await addWatchlistToSupabase(settings.userId, item.id);
                                } else {
                                  await addWatchlistApi(
                                    settings.apiBaseUrl,
                                    settings.authToken!,
                                    item.id,
                                    item.media_type
                                  );
                                }
                                await loadDynamicData(settings, daysRange);
                              }}
                              className="rounded-lg bg-[#7C3AED] px-3 py-1 text-xs font-semibold text-white"
                            >
                              + Track
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      {watchlist.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#303451] bg-[#0B1020]/40 px-4 py-3 text-sm"
                        >
                          <div>
                            <div className="font-bold">{entry.title}</div>
                            <div className="text-xs text-slate-400">
                              {entry.is_completed
                                ? "Completed"
                                : `Season ${entry.current_season} • Episode ${entry.current_episode}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const payload = {
                                  current_season: entry.current_season + 1,
                                  current_episode: 0,
                                  is_completed: false,
                                  status: "watching",
                                };
                                if (settings.userId && isSupabaseConfigured()) {
                                  await updateProgressInSupabase(settings.userId, entry.content_id, payload);
                                } else {
                                  await updateProgressApi(
                                    settings.apiBaseUrl,
                                    settings.authToken!,
                                    entry.content_id,
                                    payload
                                  );
                                }
                                await loadDynamicData(settings, daysRange);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#303451] px-2.5 py-1"
                            >
                              <Plus className="h-3 w-3" /> Season
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const payload = {
                                  current_season: entry.current_season,
                                  current_episode: Math.max(0, entry.current_episode - 1),
                                  is_completed: false,
                                  status: "watching",
                                };
                                if (settings.userId && isSupabaseConfigured()) {
                                  await updateProgressInSupabase(settings.userId, entry.content_id, payload);
                                } else {
                                  await updateProgressApi(
                                    settings.apiBaseUrl,
                                    settings.authToken!,
                                    entry.content_id,
                                    payload
                                  );
                                }
                                await loadDynamicData(settings, daysRange);
                              }}
                              className="rounded-lg border border-[#303451] p-1"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const payload = {
                                  current_season: entry.current_season,
                                  current_episode: entry.current_episode + 1,
                                  is_completed: false,
                                  status: "watching",
                                };
                                if (settings.userId && isSupabaseConfigured()) {
                                  await updateProgressInSupabase(settings.userId, entry.content_id, payload);
                                } else {
                                  await updateProgressApi(
                                    settings.apiBaseUrl,
                                    settings.authToken!,
                                    entry.content_id,
                                    payload
                                  );
                                }
                                await loadDynamicData(settings, daysRange);
                              }}
                              className="rounded-lg border border-[#303451] p-1"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (settings.userId && isSupabaseConfigured()) {
                                  await removeWatchlistFromSupabase(settings.userId, entry.id);
                                } else {
                                  await removeWatchlistApi(
                                    settings.apiBaseUrl,
                                    settings.authToken!,
                                    entry.id
                                  );
                                }
                                await loadDynamicData(settings, daysRange);
                              }}
                              className="text-slate-400 hover:text-[#EF4444]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "history" && (
              /* Panel 5: Detection History & Analytics */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold">Detection History & Analytics</h2>
                    <p className="text-sm text-slate-400">Your live protection insights</p>
                  </div>
                  <select
                    value={daysRange}
                    onChange={(e) => setDaysRange(Number(e.target.value) as 7 | 30)}
                    className={inputCls}
                  >
                    <option value={7}>Last 7 Days</option>
                    <option value={30}>Last 30 Days</option>
                  </select>
                </div>

                {/* 4 KPI Cards */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ["Total Spoilers Detected", totalDetected, "text-[#22C55E]"],
                    ["Total Protected Content", totalProtected, "text-[#A855F7]"],
                    ["Model Accuracy", modelAccuracyPct, "text-[#F59E0B]"],
                    ["Supported Websites", supportedWebsitesCount, "text-white"],
                  ].map(([label, val, cls]) => (
                    <div
                      key={String(label)}
                      className="rounded-2xl border border-[#303451]/80 bg-[#0B1020]/60 p-4 text-center"
                    >
                      <div className="text-xs text-slate-400">{label}</div>
                      <div className={`mt-1 text-2xl font-extrabold ${cls}`}>{String(val)}</div>
                    </div>
                  ))}
                </div>

                {/* Detection Activity Chart + Top Categories */}
                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  <div className="rounded-2xl border border-[#303451]/80 bg-[#0B1020]/60 p-4">
                    <div className="mb-2 text-sm font-semibold">Detection Activity</div>
                    <svg viewBox="0 0 460 150" className="h-40 w-full">
                      <defs>
                        <linearGradient id="actGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {areaD && <path d={areaD} fill="url(#actGrad)" />}
                      {pathD && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#A855F7"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      )}
                      {chartPoints.map((pt, i) => (
                        <g key={`${pt.label}_${i}`}>
                          <circle cx={pt.x} cy={pt.y} r="4" fill="#FFFFFF" stroke="#7C3AED" strokeWidth="2" />
                          <text x={pt.x} y="147" textAnchor="middle" fill="#94A3B8" fontSize="9">
                            {pt.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>

                  <div className="rounded-2xl border border-[#303451]/80 bg-[#0B1020]/60 p-4 space-y-2.5">
                    <div className="text-sm font-semibold">Top Detected Categories</div>
                    {catEntries.length > 0 ? (
                      catEntries.map(([cat, count]) => {
                        const pct = catTotal > 0 ? Math.round((count / catTotal) * 100) : 0;
                        return (
                          <div key={cat} className="space-y-1 text-sm">
                            <div className="flex justify-between">
                              <span className="capitalize text-slate-300">
                                {cat.replace(/_/g, " ")}
                              </span>
                              <span className="font-semibold">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#303451]/60">
                              <div
                                className="h-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A855F7]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-sm text-slate-400">
                        Category percentages appear dynamically as spoilers are analyzed.
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent Events Table */}
                {history.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-[#303451]/70">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#303451] text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Domain</th>
                          <th className="px-3 py-2">Severity</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">Action</th>
                          <th className="px-3 py-2">Feedback</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#303451]/50">
                        {history.map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2">{row.domain}</td>
                            <td className="px-3 py-2">{row.severity}</td>
                            <td className="px-3 py-2">{row.category.replace(/_/g, " ")}</td>
                            <td className="px-3 py-2 font-semibold">{row.action_taken}</td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!settings.authToken) return;
                                  await postFeedback(settings.apiBaseUrl, settings.authToken, {
                                    detection_event_id: row.id,
                                    fingerprint: row.id,
                                    domain: row.domain,
                                    feedback_type: "false_positive",
                                  });
                                  notify("Feedback submitted for model evaluation.");
                                }}
                                className="text-[#A855F7] hover:underline"
                              >
                                Report Incorrect
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === "privacy" && (
              <div className="space-y-6">
                <div className="space-y-4 border-b border-[#303451]/60 pb-5">
                  <h2 className="text-xl font-bold">User Profile</h2>
                  {!settings.userId && !settings.authToken ? (
                    <p className="text-sm text-slate-400">
                      Sign in under AI Detection or Popup to view and update your Supabase profile.
                    </p>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (settings.userId && isSupabaseConfigured()) {
                          await updateUserProfileInSupabase(settings.userId, {
                            display_name: profileDisplayName,
                            preferred_language: profileLang,
                            bio: profileBio,
                          });
                        }
                        const updated = {
                          ...settings,
                          displayName: profileDisplayName || settings.displayName,
                          preferredLanguage: profileLang,
                          bio: profileBio,
                        };
                        setSettings(updated);
                        await saveExtensionSettings(updated);
                        notify("User profile updated in Supabase.");
                      }}
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      <label className="text-sm">
                        <span className="mb-1 block text-slate-400">Display Name</span>
                        <input
                          type="text"
                          value={profileDisplayName}
                          onChange={(e) => setProfileDisplayName(e.target.value)}
                          className={`${inputCls} w-full`}
                        />
                      </label>
                      <label className="text-sm">
                        <span className="mb-1 block text-slate-400">Email</span>
                        <input
                          type="text"
                          disabled
                          value={settings.userEmail ?? ""}
                          className={`${inputCls} w-full opacity-70`}
                        />
                      </label>
                      <label className="text-sm">
                        <span className="mb-1 block text-slate-400">Preferred Language</span>
                        <input
                          type="text"
                          value={profileLang}
                          onChange={(e) => setProfileLang(e.target.value)}
                          className={`${inputCls} w-full`}
                        />
                      </label>
                      <label className="text-sm sm:col-span-2">
                        <span className="mb-1 block text-slate-400">Bio</span>
                        <input
                          type="text"
                          value={profileBio}
                          onChange={(e) => setProfileBio(e.target.value)}
                          placeholder="Favorite genres or shows..."
                          className={`${inputCls} w-full`}
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
                        >
                          Save Profile
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                <h2 className="text-xl font-bold">Privacy & Data Controls</h2>
                <label className="flex items-center justify-between rounded-xl border border-[#303451]/70 px-4 py-3 text-sm">
                  <span>Allow aggregated analytics statistics</span>
                  <input
                    type="checkbox"
                    checked={settings.telemetryOptIn}
                    onChange={(e) => void persist({ ...settings, telemetryOptIn: e.target.checked })}
                    className="accent-[#7C3AED]"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    await clearDecisionCache();
                    if (settings.authToken) {
                      await eraseMyCloudData(settings.apiBaseUrl, settings.authToken);
                      await loadDynamicData(settings, daysRange);
                    }
                    notify("Local cache and cloud history erased.");
                  }}
                  className="rounded-xl bg-[#EF4444] px-4 py-2 text-sm font-semibold text-white"
                >
                  Erase All My Detection History & Cache
                </button>
              </div>
            )}

            {activeTab === "appearance" && (
              <div className="space-y-5">
                <h2 className="text-xl font-bold">Appearance</h2>
                <label className="block text-sm">
                  <span className="mb-2 block text-slate-400">
                    Blur Intensity ({settings.blur_intensity_px}px)
                  </span>
                  <input
                    type="range"
                    min={6}
                    max={24}
                    value={settings.blur_intensity_px}
                    onChange={(e) =>
                      void persist({ ...settings, blur_intensity_px: Number(e.target.value) })
                    }
                    className="w-full max-w-sm accent-[#7C3AED]"
                  />
                </label>
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-4 w-4 text-[#A855F7]" />
                  <span className="text-sm">
                    Theme is synchronized live across Extension Popup and Options pages.
                  </span>
                </div>
              </div>
            )}

            {activeTab === "movies" && (
              <MoviesPlatformsPanel
                userId={settings.userId}
                policyBundle={policyBundle}
                syncState={syncState}
                historyItems={localHistoryItems}
                onRefresh={() => loadDynamicData(settings, daysRange)}
                onNotify={notify}
              />
            )}

            {activeTab === "about" && (
              <div className="space-y-3 text-sm">
                <h2 className="text-xl font-bold">About Anti-Spoilix</h2>
                <p className="text-slate-300">
                  <strong>Anti-Spoilix v1.0.0</strong> — Context-Aware Spoiler Detection and
                  Prevention Using Machine Learning and Natural Language Processing.
                </p>
                <div className="rounded-xl border border-[#303451]/70 bg-[#0B1020]/50 p-4 space-y-1.5">
                  <div>
                    Active ML Model:{" "}
                    <strong>
                      {publicStats?.model_algorithm ?? healthInfo?.algorithm ?? "Offline"} (v
                      {publicStats?.model_version ?? healthInfo?.model_version ?? "—"})
                    </strong>
                  </div>
                  <div>
                    Validated Test Accuracy / F1:{" "}
                    <strong>
                      {publicStats?.test_accuracy !== null && publicStats?.test_accuracy !== undefined
                        ? `${(publicStats.test_accuracy * 100).toFixed(1)}% / ${(
                            (publicStats.test_f1 ?? 0) * 100
                          ).toFixed(1)}%`
                        : "Connect backend to inspect"}
                    </strong>
                  </div>
                  <div>Catalog Titles Indexed: {publicStats?.catalog_titles ?? "—"}</div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

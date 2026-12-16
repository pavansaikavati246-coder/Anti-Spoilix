import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  BookmarkCheck,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  User as UserIcon,
  Users,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import {
  addGlobalBlocklistTerm,
  checkCurrentUserRole,
  deleteGlobalBlocklistTerm,
  fetchAllUsersForAdmin,
  fetchAuditLogs,
  fetchGlobalBlocklist,
  fetchSelectedUserDashboard,
  fetchTwoWayAdminState,
  toggleGlobalBlocklistTerm,
  type AdminFeedbackItem,
  type AdminGlobalConfig,
  type AdminGlobalMovie,
  type AdminGlobalPlatform,
  type AdminGlobalWebsite,
  type AdminSyncTelemetryItem,
  type AdminUpdateHistoryItem,
  type AdminUserListItem,
  type AuditLogItem,
  type GlobalBlocklistItem,
  type LiveExtensionActivityItem,
  type SelectedUserDashboardData,
} from "./services/adminData";
import { GlobalControlCenter } from "./components/GlobalControlCenter";

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionUser, setSessionUser] = useState<{ id: string; email: string } | null>(null);
  const [role, setRole] = useState<string>("user");

  // Login form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Admin state
  const [activeView, setActiveView] = useState<"users" | "global" | "blocklist">("global");
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedDashboard, setSelectedDashboard] = useState<SelectedUserDashboardData | null>(null);
  const [loadingUserPanel, setLoadingUserPanel] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Two-Way Global Control state
  const [globalMovies, setGlobalMovies] = useState<AdminGlobalMovie[]>([]);
  const [globalPlatforms, setGlobalPlatforms] = useState<AdminGlobalPlatform[]>([]);
  const [globalWebsites, setGlobalWebsites] = useState<AdminGlobalWebsite[]>([]);
  const [globalConfig, setGlobalConfig] = useState<AdminGlobalConfig | null>(null);
  const [updateHistory, setUpdateHistory] = useState<AdminUpdateHistoryItem[]>([]);
  const [syncTelemetry, setSyncTelemetry] = useState<AdminSyncTelemetryItem[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<AdminFeedbackItem[]>([]);
  const [liveActivity, setLiveActivity] = useState<LiveExtensionActivityItem[]>([]);
  const [globalLiveTotals, setGlobalLiveTotals] = useState<{
    pages: number;
    detected: number;
    blocked: number;
  }>({ pages: 0, detected: 0, blocked: 0 });

  // Global Blocklist & Audit Logs
  const [blocklist, setBlocklist] = useState<GlobalBlocklistItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [newTerm, setNewTerm] = useState("");
  const [newTermType, setNewTermType] = useState<"keyword" | "domain" | "title">("keyword");

  // Prevents stale/mixed data if administrator switches rapidly between users
  const activeUserRequestRef = useRef<string | null>(null);

  const loadSelectedUser = useCallback(async (uid: string) => {
    activeUserRequestRef.current = uid;
    setLoadingUserPanel(true);
    setPanelError(null);
    setSelectedDashboard(null);
    try {
      const data = await fetchSelectedUserDashboard(uid);
      if (activeUserRequestRef.current === uid) {
        setSelectedDashboard(data);
      }
    } catch (err) {
      if (activeUserRequestRef.current === uid) {
        setPanelError(err instanceof Error ? err.message : "Failed to load user records.");
      }
    } finally {
      if (activeUserRequestRef.current === uid) {
        setLoadingUserPanel(false);
      }
    }
  }, []);

  const loadAdminOverview = useCallback(async () => {
    try {
      const [userRows, blkRows, logRows, twoWay] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchGlobalBlocklist(),
        fetchAuditLogs(),
        fetchTwoWayAdminState(),
      ]);
      setUsers(userRows);
      setBlocklist(blkRows);
      setAuditLogs(logRows);
      setGlobalMovies(twoWay.movies);
      setGlobalPlatforms(twoWay.platforms);
      setGlobalWebsites(twoWay.websites);
      setGlobalConfig(twoWay.config);
      setUpdateHistory(twoWay.history);
      setSyncTelemetry(twoWay.syncTelemetry);
      setFeedbackItems(twoWay.feedback);
      setLiveActivity(twoWay.liveActivity);
      setGlobalLiveTotals(twoWay.globalLiveTotals);
      setSelectedUserId((prev) => {
        if (prev && userRows.some((u) => u.id === prev)) return prev;
        return userRows[0]?.id ?? null;
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : "Failed to load admin overview.");
    }
  }, []);

  const refreshAuthAndRole = useCallback(async () => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user) {
      setSessionUser(null);
      setRole("user");
      setAuthLoading(false);
      return;
    }
    const resolvedRole = await checkCurrentUserRole(user.id);
    setSessionUser({ id: user.id, email: user.email ?? "" });
    setRole(resolvedRole);
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    void refreshAuthAndRole();
    if (!supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      void refreshAuthAndRole();
    });
    return () => listener.subscription.unsubscribe();
  }, [refreshAuthAndRole]);

  const isAuthorizedSuperAdmin = Boolean(
    sessionUser &&
      role === "super_admin" &&
      sessionUser.email.trim().toLowerCase() === "pavansaikavati246@gmail.com"
  );

  useEffect(() => {
    if (isAuthorizedSuperAdmin) {
      void loadAdminOverview();
    } else {
      setUsers([]);
      setSelectedUserId(null);
      setSelectedDashboard(null);
    }
  }, [isAuthorizedSuperAdmin, loadAdminOverview]);

  useEffect(() => {
    if (isAuthorizedSuperAdmin && selectedUserId) {
      void loadSelectedUser(selectedUserId);
    }
  }, [isAuthorizedSuperAdmin, selectedUserId, loadSelectedUser]);

  // Supabase Realtime sync for live Admin Dashboard updates without manual refresh
  useEffect(() => {
    const client = supabase;
    if (!client || !isAuthorizedSuperAdmin) return;

    void client.auth.getSession().then(({ data }) => {
      if (data?.session?.access_token) {
        void client.realtime.setAuth(data.session.access_token);
      }
    });

    const handleRealtime = () => {
      void loadAdminOverview();
      if (activeUserRequestRef.current) {
        const uid = activeUserRequestRef.current;
        void fetchSelectedUserDashboard(uid).then((data) => {
          if (activeUserRequestRef.current === uid) {
            setSelectedDashboard(data);
          }
        });
      }
    };

    const channel = client
      .channel("anti-spoilix-super-admin-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "users" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "custom_keywords" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_watchlists" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_content_progress" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "protection_rules" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_preferences" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_profiles" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "spoilers" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_blocklist" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "audit_logs" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_movie_blacklist" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_platform_settings" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_website_settings" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_protection_settings" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "global_update_history" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "extension_sync_status" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "detection_feedback" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "detection_history" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "detection_events" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "aggregated_statistics" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_movie_blacklist" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_platform_preferences" }, handleRealtime)
      .on("postgres_changes", { event: "*", schema: "public", table: "protected_websites" }, handleRealtime)
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [isAuthorizedSuperAdmin, loadAdminOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthError(null);
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw new Error(error.message);
      setPassword("");
      await refreshAuthAndRole();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSessionUser(null);
    setRole("user");
    setSelectedDashboard(null);
    setSelectedUserId(null);
    setUsers([]);
  };

  if (!isSupabaseConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] p-6 text-white">
        <div className="max-w-md rounded-2xl border border-[#EF4444]/40 bg-[#151A2E] p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#EF4444]" />
          <h1 className="mt-3 text-xl font-bold">Supabase Environment Missing</h1>
          <p className="mt-2 text-sm text-slate-300">
            Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in
            Vercel Environment Variables (never use the Service Role Key).
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] text-slate-300">
        Verifying Super Admin authorization...
      </div>
    );
  }

  // Unauthenticated view
  if (!sessionUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,rgba(124,58,237,0.22),transparent_55%)] bg-[#0B1020] p-6">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#303451] bg-[#151A2E]/90 p-7 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#A855F7]">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">ANTI-SPOILIX</h1>
              <p className="text-xs font-medium text-[#A855F7]">Super Admin Control Portal</p>
            </div>
          </div>

          {authError && (
            <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-2 text-sm text-[#EF4444]">
              {authError}
            </div>
          )}

          <label className="block text-sm">
            <span className="mb-1 block text-slate-300">Super Admin Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pavansaikavati246@gmail.com"
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
            />
          </label>

          <label className="block text-sm">
            <span className="mb-1 block text-slate-300">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
            />
          </label>

          <button
            type="submit"
            disabled={signingIn}
            className="w-full rounded-xl bg-[#7C3AED] py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
          >
            {signingIn ? "Verifying..." : "Sign In to Super Admin"}
          </button>
        </form>
      </div>
    );
  }

  // Secure SUPER_ADMIN Route Guard — normal users see Access Denied
  if (!isAuthorizedSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] p-6">
        <div
          data-testid="access-denied"
          className="max-w-md space-y-4 rounded-2xl border border-[#EF4444]/50 bg-[#151A2E] p-8 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EF4444]/20 text-[#EF4444]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Access Denied</h1>
          <p className="text-sm text-slate-300">
            Account <strong>{sessionUser.email}</strong> has role <code>{role}</code>. Only{" "}
            <strong>SUPER_ADMIN</strong> accounts are authorized to view Anti-Spoilix administration
            records.
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#303451] px-4 py-2 text-sm font-semibold text-white hover:border-[#EF4444] hover:text-[#EF4444]"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#0B1020] text-white">
      {/* Top Navigation */}
      <header className="border-b border-[#303451] bg-[#151A2E]/90 px-6 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#A855F7]">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight">ANTI-SPOILIX SUPER ADMIN</div>
              <div className="text-xs text-[#22C55E]">
                Realtime RLS Active • {sessionUser.email} (SUPER_ADMIN)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView("global")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${
                activeView === "global"
                  ? "bg-[#7C3AED] text-white"
                  : "border border-[#303451] text-slate-300"
              }`}
            >
              <ShieldCheck className="h-4 w-4" /> Global Control ({globalMovies.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("users")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${
                activeView === "users"
                  ? "bg-[#7C3AED] text-white"
                  : "border border-[#303451] text-slate-300"
              }`}
            >
              <Users className="h-4 w-4" /> Users Inspector ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("blocklist")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${
                activeView === "blocklist"
                  ? "bg-[#7C3AED] text-white"
                  : "border border-[#303451] text-slate-300"
              }`}
            >
              <ShieldAlert className="h-4 w-4" /> Global Blocklist &amp; Audit
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#303451] px-3 py-2 text-sm text-slate-300 hover:border-[#EF4444] hover:text-[#EF4444]"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      {activeView === "global" ? (
        <GlobalControlCenter
          actorUserId={sessionUser.id}
          movies={globalMovies}
          platforms={globalPlatforms}
          websites={globalWebsites}
          config={globalConfig}
          history={updateHistory}
          syncTelemetry={syncTelemetry}
          feedback={feedbackItems}
          liveActivity={liveActivity}
          globalLiveTotals={globalLiveTotals}
          onRefresh={loadAdminOverview}
        />
      ) : activeView === "users" ? (
        <div className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-[330px_1fr]">
          {/* LEFT SIDEBAR: Dynamic Users List */}
          <aside className="flex h-[calc(100vh-140px)] flex-col rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Users List
              </h2>
              <span className="rounded-full bg-[#7C3AED]/20 px-2.5 py-0.5 text-xs font-semibold text-[#A855F7]">
                {filteredUsers.length}
              </span>
            </div>

            <div className="relative mb-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, or user_id..."
                className="w-full rounded-xl border border-[#303451] bg-[#0B1020] py-2 pl-9 pr-3 text-sm text-white"
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredUsers.map((u) => {
                const isSelected = u.id === selectedUserId;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-[#A855F7] bg-[#7C3AED]/25"
                        : "border-[#303451]/70 bg-[#0B1020]/60 hover:border-[#7C3AED]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-white">{u.display_name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          u.shield_enabled
                            ? "bg-[#22C55E]/20 text-[#22C55E]"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {u.shield_enabled ? "Shield ON" : "Shield OFF"}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-400">{u.email}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="uppercase text-[#A855F7]">{u.role}</span>
                      <span>{u.sensitivity}</span>
                    </div>
                  </button>
                );
              })}
              {filteredUsers.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-400">
                  No matching users found.
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT PANEL: Dynamic Selected User Dashboard */}
          <main className="space-y-5">
            {panelError && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-4 py-3 text-sm text-[#EF4444]">
                {panelError}
              </div>
            )}

            {!selectedUserId ? (
              <div className="flex h-64 items-center justify-center rounded-2xl border border-[#303451] bg-[#151A2E]/60 text-slate-400">
                Select a user on the left to inspect their live Supabase dashboard.
              </div>
            ) : loadingUserPanel || !selectedDashboard || selectedDashboard.userId !== selectedUserId ? (
              <div className="flex h-64 items-center justify-center rounded-2xl border border-[#303451] bg-[#151A2E]/60 text-slate-300">
                Loading selected user records ({selectedUserId})...
              </div>
            ) : (
              <>
                {/* 1 & 2: User Profile + Email */}
                <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#7C3AED]/25 text-[#A855F7]">
                        <UserIcon className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold">
                          {selectedDashboard.profile?.display_name ?? "Unknown User"}
                        </h2>
                        <div className="flex items-center gap-2 text-sm text-slate-300">
                          <Mail className="h-3.5 w-3.5 text-[#A855F7]" />
                          <span>{selectedDashboard.profile?.email}</span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          User ID: <code>{selectedDashboard.userId}</code>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-[#7C3AED]/20 px-3 py-1 font-semibold uppercase text-[#A855F7]">
                        {selectedDashboard.profile?.role ?? "user"}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 font-semibold ${
                          selectedDashboard.profile?.is_active
                            ? "bg-[#22C55E]/20 text-[#22C55E]"
                            : "bg-[#EF4444]/20 text-[#EF4444]"
                        }`}
                      >
                        {selectedDashboard.profile?.is_active ? "Active" : "Inactive"}
                      </span>
                      <span className="rounded-full border border-[#303451] px-3 py-1 text-slate-300">
                        Lang: {selectedDashboard.profile?.preferred_language ?? "en"}
                      </span>
                    </div>
                  </div>
                  {selectedDashboard.profile?.bio && (
                    <p className="mt-3 text-sm text-slate-300">{selectedDashboard.profile.bio}</p>
                  )}
                </section>

                {/* 5 & 6: Shield Status + User Preferences */}
                <div className="grid gap-5 md:grid-cols-2">
                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      {selectedDashboard.shieldStatus?.enabled ? (
                        <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                      ) : (
                        <ShieldOff className="h-4 w-4 text-[#EF4444]" />
                      )}
                      Shield Status
                    </h3>
                    {selectedDashboard.shieldStatus ? (
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Protection Shield</span>
                          <span
                            className={
                              selectedDashboard.shieldStatus.enabled
                                ? "font-bold text-[#22C55E]"
                                : "font-bold text-[#EF4444]"
                            }
                          >
                            {selectedDashboard.shieldStatus.enabled ? "ENABLED" : "PAUSED"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Sensitivity</span>
                          <span className="font-semibold capitalize">
                            {selectedDashboard.shieldStatus.sensitivity}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Blur / Fallback</span>
                          <span>
                            {selectedDashboard.shieldStatus.auto_blur ? "Auto-Blur" : "Hide"} (
                            {selectedDashboard.shieldStatus.blur_intensity_px}px)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Untracked / Rewatch</span>
                          <span>
                            {selectedDashboard.shieldStatus.protect_untracked_spoilers ? "On" : "Off"} /{" "}
                            {selectedDashboard.shieldStatus.strict_rewatch_mode ? "Strict" : "Normal"}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-slate-400">No protection rules configured.</div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <Settings className="h-4 w-4 text-[#A855F7]" /> User Preferences
                    </h3>
                    {selectedDashboard.preferences ? (
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Theme</span>
                          <span className="capitalize">{selectedDashboard.preferences.theme}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Warning Badge</span>
                          <span>
                            {selectedDashboard.preferences.show_warning_badge ? "Visible" : "Hidden"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Analytics Consent</span>
                          <span>
                            {selectedDashboard.preferences.analytics_opt_in ? "Opted In" : "Opted Out"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Minimal History</span>
                          <span>
                            {selectedDashboard.preferences.store_minimal_history ? "Enabled" : "Disabled"}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-slate-400">No preference row found.</div>
                    )}
                  </section>
                </div>

                {/* 3 & 4: Custom Spoiler Keywords + Watchlist */}
                <div className="grid gap-5 md:grid-cols-2">
                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <KeyRound className="h-4 w-4 text-[#A855F7]" /> Custom Spoiler Keywords (
                      {selectedDashboard.keywords.length})
                    </h3>
                    {selectedDashboard.keywords.length === 0 ? (
                      <div className="text-sm text-slate-400">No custom keywords saved.</div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {selectedDashboard.keywords.map((k) => (
                          <span
                            key={k.id}
                            className="rounded-full border border-[#A855F7]/50 bg-[#7C3AED]/20 px-3 py-1 text-sm font-medium text-white"
                          >
                            {k.keyword}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <BookmarkCheck className="h-4 w-4 text-[#A855F7]" /> Watchlist (
                      {selectedDashboard.watchlist.length})
                    </h3>
                    {selectedDashboard.watchlist.length === 0 ? (
                      <div className="text-sm text-slate-400">Watchlist is empty.</div>
                    ) : (
                      <div className="space-y-2">
                        {selectedDashboard.watchlist.map((w) => (
                          <div
                            key={w.id}
                            className="flex items-center justify-between rounded-xl border border-[#303451]/70 bg-[#0B1020]/60 px-3 py-2 text-sm"
                          >
                            <div>
                              <div className="font-semibold">{w.title}</div>
                              <div className="text-xs text-slate-400">
                                {w.media_type} •{" "}
                                {w.is_completed
                                  ? "Completed"
                                  : `S${w.current_season}E${w.current_episode}`}
                              </div>
                            </div>
                            <span className="rounded bg-[#7C3AED]/20 px-2 py-0.5 text-xs text-[#A855F7]">
                              {w.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* Personal Two-Way Movies, Platforms & Sync State */}
                <div className="grid gap-5 md:grid-cols-2">
                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 flex items-center justify-between text-base font-bold">
                      <span>Personal Movie Blacklist ({selectedDashboard.personalMovies.length})</span>
                      {selectedDashboard.syncStatus && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          Ext v{selectedDashboard.syncStatus.extension_version} • Global v
                          {selectedDashboard.syncStatus.synced_version}
                        </span>
                      )}
                    </h3>
                    {selectedDashboard.personalMovies.length === 0 ? (
                      <div className="text-sm text-slate-400">No personal movies added by this user.</div>
                    ) : (
                      <div className="space-y-2">
                        {selectedDashboard.personalMovies.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between rounded-xl border border-[#303451]/70 bg-[#0B1020]/60 px-3 py-2 text-sm"
                          >
                            <div>
                              <div className="font-semibold">{m.title}</div>
                              <div className="text-xs text-slate-400">
                                {m.language} • {m.protection_mode}
                              </div>
                            </div>
                            <span
                              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                                m.is_active
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-700 text-slate-300"
                              }`}
                            >
                              {m.is_active ? "Active" : "Paused"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                    <h3 className="mb-3 text-base font-bold">
                      Platform &amp; Website Rules ({selectedDashboard.personalPlatforms.length} plat /{" "}
                      {selectedDashboard.personalWebsites.length} sites)
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDashboard.personalPlatforms.map((p) => (
                          <span
                            key={p.platform_key}
                            className={`rounded-full px-2.5 py-1 font-semibold ${
                              p.is_enabled
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-slate-700 text-slate-300"
                            }`}
                          >
                            {p.platform_key}: {p.is_enabled ? "ON" : "OFF"}
                          </span>
                        ))}
                        {selectedDashboard.personalPlatforms.length === 0 && (
                          <span className="text-slate-400">Using default global platform availability.</span>
                        )}
                      </div>
                      {selectedDashboard.personalWebsites.map((w) => (
                        <div
                          key={w.domain}
                          className="flex items-center justify-between rounded-lg border border-[#303451]/70 bg-[#0B1020]/60 px-2.5 py-1.5"
                        >
                          <span>{w.domain}</span>
                          <span className="text-purple-300">
                            {w.website_level_block ? "Site Block ON" : w.mode}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* 7: Account Activity */}
                <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-base font-bold">
                      <Activity className="h-4 w-4 text-[#22C55E]" /> Account Activity
                    </h3>
                    <div className="flex gap-3 text-xs text-slate-300">
                      <span>Pages: {selectedDashboard.activity.pages_protected}</span>
                      <span>Scans: {selectedDashboard.activity.total_scans}</span>
                      <span>
                        Spoilers Detected: {selectedDashboard.activity.total_spoilers_detected}
                      </span>
                      <span>
                        Spoilers Blocked: {selectedDashboard.activity.total_spoilers_blocked}
                      </span>
                    </div>
                  </div>
                  {selectedDashboard.activity.recent_history.length === 0 &&
                  selectedDashboard.activity.recent_spoilers.length === 0 ? (
                    <div className="text-sm text-slate-400">No recent detection activity yet.</div>
                  ) : (
                    <div className="space-y-2 text-sm">
                      {selectedDashboard.activity.recent_spoilers.map((sp) => (
                        <div
                          key={sp.id}
                          className="flex flex-wrap items-center justify-between rounded-xl border border-[#A855F7]/40 bg-[#7C3AED]/10 px-3 py-2"
                        >
                          <span>
                            <strong>{sp.keyword ?? sp.title ?? "Spoiler"}</strong>
                            {sp.movie ? ` • ${sp.movie}` : ""}
                          </span>
                          <span className="text-xs text-slate-400">
                            {sp.category} • {new Date(sp.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                      {selectedDashboard.activity.recent_history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between rounded-xl border border-[#303451]/60 bg-[#0B1020]/50 px-3 py-2"
                        >
                          <span>
                            <strong>{h.domain}</strong> ({h.mode} • {h.item_count} items)
                          </span>
                          <span className="text-xs text-slate-400">
                            {h.spoiler_count} spoilers / {h.blocked_count} blocked •{" "}
                            {new Date(h.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </main>
        </div>
      ) : (
        <div className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-2">
          {/* Global Blocklist Management */}
          <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
            <h2 className="mb-3 text-lg font-bold">Global Blocklist (Realtime Pushed)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTerm.trim()) return;
                await addGlobalBlocklistTerm(sessionUser.id, newTerm, newTermType);
                setNewTerm("");
                await loadAdminOverview();
              }}
              className="mb-4 flex gap-2"
            >
              <input
                type="text"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                placeholder="Global spoiler term or title..."
                className="flex-1 rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
              />
              <select
                value={newTermType}
                onChange={(e) => setNewTermType(e.target.value as any)}
                className="rounded-xl border border-[#303451] bg-[#0B1020] px-3 py-2 text-sm text-white"
              >
                <option value="keyword">Keyword</option>
                <option value="title">Title</option>
                <option value="domain">Domain</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </form>

            <div className="space-y-2">
              {blocklist.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-[#303451]/70 bg-[#0B1020]/50 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold">{b.term}</span>{" "}
                    <span className="text-xs text-[#A855F7]">({b.block_type})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleGlobalBlocklistTerm(sessionUser.id, b.id, !b.is_active).then(() =>
                          loadAdminOverview()
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        b.is_active
                          ? "bg-[#22C55E]/20 text-[#22C55E]"
                          : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {b.is_active ? "Active" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteGlobalBlocklistTerm(sessionUser.id, b.id).then(() =>
                          loadAdminOverview()
                        )
                      }
                      className="text-slate-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {blocklist.length === 0 && (
                <div className="text-sm text-slate-400">No global blocklist terms added yet.</div>
              )}
            </div>
          </section>

          {/* Admin Audit Logs */}
          <section className="rounded-2xl border border-[#303451] bg-[#151A2E]/85 p-5">
            <h2 className="mb-3 text-lg font-bold">Admin Audit Logs</h2>
            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1 text-sm">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#303451]/70 bg-[#0B1020]/50 px-3 py-2"
                >
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#A855F7]">{log.action}</span>
                    <span className="text-xs text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-300">
                    {log.resource_type}: {log.resource_id ?? "—"}
                  </div>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <div className="text-sm text-slate-400">No audit log entries recorded yet.</div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

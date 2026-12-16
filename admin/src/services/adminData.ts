import { supabase } from "../lib/supabase";

export interface AdminUserListItem {
  id: string;
  email: string;
  display_name: string;
  is_active: boolean;
  is_verified: boolean;
  role: string;
  shield_enabled: boolean;
  sensitivity: string;
  last_login_at: string | null;
  created_at: string;
}

export interface SelectedUserDashboardData {
  userId: string;
  profile: {
    id: string;
    email: string;
    display_name: string;
    is_active: boolean;
    is_verified: boolean;
    role: string;
    preferred_language: string;
    timezone: string;
    bio: string | null;
    avatar_url: string | null;
    last_login_at: string | null;
    created_at: string;
  } | null;
  keywords: Array<{ id: string; keyword: string; is_regex: boolean; created_at: string }>;
  watchlist: Array<{
    id: string;
    content_id: string;
    title: string;
    media_type: string;
    status: string;
    current_season: number;
    current_episode: number;
    is_completed: boolean;
    updated_at: string;
  }>;
  shieldStatus: {
    enabled: boolean;
    sensitivity: string;
    auto_blur: boolean;
    blur_intensity_px: number;
    protect_untracked_spoilers: boolean;
    strict_rewatch_mode: boolean;
    use_local_fallback: boolean;
    updated_at: string;
  } | null;
  preferences: {
    theme: string;
    blur_intensity_px: number;
    show_warning_badge: boolean;
    email_notifications: boolean;
    analytics_opt_in: boolean;
    store_minimal_history: boolean;
  } | null;
  activity: {
    pages_protected: number;
    total_scans: number;
    total_spoilers_detected: number;
    total_spoilers_blocked: number;
    recent_history: Array<{
      id: string;
      domain: string;
      model_version: string;
      mode: string;
      item_count: number;
      spoiler_count: number;
      blocked_count: number;
      created_at: string;
    }>;
    recent_spoilers: Array<{
      id: string;
      keyword: string | null;
      movie: string | null;
      title: string | null;
      content_snippet: string;
      category: string;
      severity: string;
      source_domain: string | null;
      created_at: string;
    }>;
  };
  personalMovies: Array<{
    id: string;
    title: string;
    language: string;
    protection_mode: string;
    is_active: boolean;
    created_at: string;
  }>;
  personalPlatforms: Array<{
    platform_key: string;
    is_enabled: boolean;
    updated_at: string;
  }>;
  personalWebsites: Array<{
    domain: string;
    mode: string;
    website_level_block: boolean;
  }>;
  syncStatus: {
    synced_version: number;
    extension_version: string;
    status: string;
    last_synced_at: string;
  } | null;
}

export interface LiveExtensionActivityItem {
  id: string;
  user_id: string;
  user_email: string;
  domain: string;
  mode: string;
  item_count: number;
  spoiler_count: number;
  blocked_count: number;
  created_at: string;
}

export interface GlobalBlocklistItem {
  id: string;
  term: string;
  keyword?: string | null;
  block_type: "keyword" | "domain" | "title";
  category: string;
  is_active: boolean;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminGlobalMovie {
  id: string;
  title: string;
  original_title: string | null;
  alternative_titles: string[];
  regional_titles: string[];
  transliterated_titles: string[];
  spelling_variations: string[];
  character_names: string[];
  movie_aliases: string[];
  language: string;
  release_year: number | null;
  release_date: string | null;
  content_type:
    | "movie"
    | "series"
    | "web_series"
    | "short_film"
    | "shorts"
    | "anime"
    | "book"
    | "upcoming";
  protection_mode: "spoiler_only" | "complete_movie_protection";
  is_mandatory: boolean;
  is_active: boolean;
  is_archived: boolean;
  version_number: number;
  created_at: string;
  updated_at: string;
}

export interface AdminGlobalPlatform {
  id: string;
  platform_key: string;
  display_name: string;
  domains: string[];
  is_globally_enabled: boolean;
  is_mandatory: boolean;
  default_mode: "spoiler_only" | "complete_movie_protection";
  integration_status: string;
  last_error: string | null;
  updated_at: string;
}

export interface AdminGlobalWebsite {
  id: string;
  domain: string;
  display_name: string;
  protection_scope: "movie_based" | "website_block" | "both";
  default_blocking_enabled: boolean;
  is_mandatory: boolean;
  is_active: boolean;
  is_archived: boolean;
  updated_at: string;
}

export interface AdminGlobalConfig {
  id: string;
  global_spoiler_detection: boolean;
  default_protection_mode: "spoiler_only" | "complete_movie_protection";
  default_severity_level: "low" | "medium" | "high";
  default_blur_intensity_px: number;
  default_warning_enabled: boolean;
  mandatory_enforce_global_movies: boolean;
  mandatory_enforce_complete_mode: boolean;
  mandatory_block_configured_sites: boolean;
  global_version: number;
  last_published_at: string;
}

export interface AdminUpdateHistoryItem {
  id: string;
  version_number: number;
  change_type: string;
  change_summary: string;
  snapshot_stats: Record<string, unknown>;
  published_at: string;
}

export interface AdminSyncTelemetryItem {
  user_id: string;
  synced_version: number;
  extension_version: string;
  status: string;
  last_synced_at: string;
}

export interface AdminFeedbackItem {
  id: string;
  user_id: string;
  domain: string;
  feedback_type: string;
  movie_title: string | null;
  predicted_severity: string | null;
  actual_expectation: string | null;
  notes: string | null;
  review_status: string;
  admin_resolution_notes: string | null;
  created_at: string;
}

export async function checkCurrentUserRole(userId: string): Promise<string> {
  if (!supabase) return "USER";
  const [userRes, rolesRes] = await Promise.all([
    supabase.from("users").select("role").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  const directRole = String(userRes.data?.role ?? "").toUpperCase();
  if (directRole === "SUPER_ADMIN") return "super_admin";
  const roles = (rolesRes.data ?? []).map((r: any) => String(r.role).toLowerCase());
  if (roles.includes("super_admin")) return "super_admin";
  if (roles.includes("admin")) return "admin";
  return "user";
}

export async function fetchAllUsersForAdmin(): Promise<AdminUserListItem[]> {
  if (!supabase) return [];
  const [usersRes, rolesRes, rulesRes] = await Promise.all([
    supabase
      .from("users")
      .select("id,email,display_name,is_active,is_verified,last_login_at,created_at")
      .order("created_at", { ascending: false }),
    supabase.from("user_roles").select("user_id,role"),
    supabase.from("protection_rules").select("user_id,enabled,sensitivity"),
  ]);

  if (usersRes.error) throw new Error(usersRes.error.message);

  const roleMap = new Map<string, string>();
  for (const r of rolesRes.data ?? []) {
    const uid = String(r.user_id);
    const val = String(r.role);
    const prev = roleMap.get(uid);
    if (val === "super_admin" || (!prev && val) || (prev === "user" && val === "admin")) {
      roleMap.set(uid, val);
    }
  }

  const ruleMap = new Map<string, { enabled: boolean; sensitivity: string }>();
  for (const rule of rulesRes.data ?? []) {
    ruleMap.set(String(rule.user_id), {
      enabled: Boolean(rule.enabled),
      sensitivity: String(rule.sensitivity ?? "medium"),
    });
  }

  return (usersRes.data ?? []).map((u: any) => {
    const rule = ruleMap.get(String(u.id));
    return {
      id: String(u.id),
      email: String(u.email),
      display_name: String(u.display_name),
      is_active: Boolean(u.is_active),
      is_verified: Boolean(u.is_verified),
      role: roleMap.get(String(u.id)) ?? "user",
      shield_enabled: rule?.enabled ?? true,
      sensitivity: rule?.sensitivity ?? "medium",
      last_login_at: u.last_login_at ? String(u.last_login_at) : null,
      created_at: String(u.created_at),
    };
  });
}

export async function fetchSelectedUserDashboard(
  userId: string
): Promise<SelectedUserDashboardData> {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const [
    userRes,
    profRes,
    roleRes,
    kwRes,
    wlRes,
    progRes,
    rulesRes,
    prefRes,
    consentRes,
    histRes,
    spoilersRes,
    aggRes,
    uMoviesRes,
    uPlatRes,
    uSitesRes,
    uSyncRes,
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id,email,display_name,is_active,is_verified,last_login_at,created_at")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("user_profiles")
      .select("preferred_language,timezone,bio,avatar_url")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase
      .from("custom_keywords")
      .select("id,keyword,is_regex,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_watchlists")
      .select("id,content_id,status,updated_at,content_catalog(title,media_type)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("user_content_progress")
      .select("content_id,current_season,current_episode,is_completed")
      .eq("user_id", userId),
    supabase
      .from("protection_rules")
      .select(
        "enabled,sensitivity,auto_blur,blur_intensity_px,protect_untracked_spoilers,strict_rewatch_mode,use_local_fallback,updated_at"
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("user_preferences")
      .select("theme,blur_intensity_px,show_warning_badge,email_notifications")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("privacy_consents")
      .select("analytics_opt_in,store_minimal_history")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("detection_history")
      .select("id,domain,model_version,mode,item_count,spoiler_count,blocked_count,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("spoilers")
      .select("id,keyword,movie,title,content_snippet,category,severity,source_domain,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("aggregated_statistics")
      .select("pages_protected,items_analyzed,spoilers_detected,spoilers_blocked")
      .eq("user_id", userId),
    supabase
      .from("user_movie_blacklist")
      .select("id,title,language,protection_mode,is_active,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_platform_preferences")
      .select("platform_key,is_enabled,updated_at")
      .eq("user_id", userId)
      .order("platform_key"),
    supabase
      .from("protected_websites")
      .select("domain,mode,website_level_block")
      .eq("user_id", userId)
      .order("domain"),
    supabase
      .from("extension_sync_status")
      .select("synced_version,extension_version,status,last_synced_at")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (userRes.error) throw new Error(userRes.error.message);

  const roles = (roleRes.data ?? []).map((r: any) => String(r.role));
  const highestRole = roles.includes("super_admin")
    ? "super_admin"
    : roles.includes("admin")
      ? "admin"
      : "user";

  const progMap = new Map<
    string,
    { current_season: number; current_episode: number; is_completed: boolean }
  >();
  for (const p of progRes.data ?? []) {
    progMap.set(String(p.content_id), {
      current_season: Number(p.current_season ?? 1),
      current_episode: Number(p.current_episode ?? 0),
      is_completed: Boolean(p.is_completed),
    });
  }

  const historyRows = (histRes.data ?? []).map((h: any) => ({
    id: String(h.id),
    domain: String(h.domain),
    model_version: String(h.model_version),
    mode: String(h.mode),
    item_count: Number(h.item_count ?? 0),
    spoiler_count: Number(h.spoiler_count ?? 0),
    blocked_count: Number(h.blocked_count ?? 0),
    created_at: String(h.created_at),
  }));

  return {
    userId,
    profile: userRes.data
      ? {
          id: String(userRes.data.id),
          email: String(userRes.data.email),
          display_name: String(userRes.data.display_name),
          is_active: Boolean(userRes.data.is_active),
          is_verified: Boolean(userRes.data.is_verified),
          role: highestRole,
          preferred_language: String(profRes.data?.preferred_language ?? "en"),
          timezone: String(profRes.data?.timezone ?? "UTC"),
          bio: profRes.data?.bio ? String(profRes.data.bio) : null,
          avatar_url: profRes.data?.avatar_url ? String(profRes.data.avatar_url) : null,
          last_login_at: userRes.data.last_login_at ? String(userRes.data.last_login_at) : null,
          created_at: String(userRes.data.created_at),
        }
      : null,
    keywords: (kwRes.data ?? []).map((k: any) => ({
      id: String(k.id),
      keyword: String(k.keyword),
      is_regex: Boolean(k.is_regex),
      created_at: String(k.created_at),
    })),
    watchlist: (wlRes.data ?? []).map((w: any) => {
      const cat = Array.isArray(w.content_catalog) ? w.content_catalog[0] : w.content_catalog;
      const prog = progMap.get(String(w.content_id));
      return {
        id: String(w.id),
        content_id: String(w.content_id),
        title: String(cat?.title ?? "Untitled"),
        media_type: String(cat?.media_type ?? "tv"),
        status: String(w.status ?? "watching"),
        current_season: prog?.current_season ?? 1,
        current_episode: prog?.current_episode ?? 0,
        is_completed: prog?.is_completed ?? false,
        updated_at: String(w.updated_at),
      };
    }),
    shieldStatus: rulesRes.data
      ? {
          enabled: Boolean(rulesRes.data.enabled),
          sensitivity: String(rulesRes.data.sensitivity ?? "medium"),
          auto_blur: Boolean(rulesRes.data.auto_blur),
          blur_intensity_px: Number(rulesRes.data.blur_intensity_px ?? 12),
          protect_untracked_spoilers: Boolean(rulesRes.data.protect_untracked_spoilers),
          strict_rewatch_mode: Boolean(rulesRes.data.strict_rewatch_mode),
          use_local_fallback: Boolean(rulesRes.data.use_local_fallback),
          updated_at: String(rulesRes.data.updated_at),
        }
      : null,
    preferences: prefRes.data
      ? {
          theme: String(prefRes.data.theme ?? "dark"),
          blur_intensity_px: Number(prefRes.data.blur_intensity_px ?? 12),
          show_warning_badge: Boolean(prefRes.data.show_warning_badge),
          email_notifications: Boolean(prefRes.data.email_notifications),
          analytics_opt_in: Boolean(consentRes.data?.analytics_opt_in ?? true),
          store_minimal_history: Boolean(consentRes.data?.store_minimal_history ?? true),
        }
      : null,
    activity: {
      pages_protected: (aggRes.data ?? []).reduce(
        (sum: number, r: any) => sum + Number(r.pages_protected ?? 0),
        0
      ),
      total_scans: historyRows.length,
      total_spoilers_detected: Math.max(
        historyRows.reduce((s, r) => s + r.spoiler_count, 0),
        (aggRes.data ?? []).reduce((sum: number, r: any) => sum + Number(r.spoilers_detected ?? 0), 0)
      ),
      total_spoilers_blocked: Math.max(
        historyRows.reduce((s, r) => s + r.blocked_count, 0),
        (aggRes.data ?? []).reduce((sum: number, r: any) => sum + Number(r.spoilers_blocked ?? 0), 0)
      ),
      recent_history: historyRows,
      recent_spoilers: (spoilersRes.data ?? []).map((sp: any) => ({
        id: String(sp.id),
        keyword: sp.keyword ? String(sp.keyword) : null,
        movie: sp.movie ? String(sp.movie) : null,
        title: sp.title ? String(sp.title) : null,
        content_snippet: String(sp.content_snippet ?? ""),
        category: String(sp.category),
        severity: String(sp.severity),
        source_domain: sp.source_domain ? String(sp.source_domain) : null,
        created_at: String(sp.created_at),
      })),
    },
    personalMovies: (uMoviesRes.data ?? []).map((m: any) => ({
      id: String(m.id),
      title: String(m.title),
      language: String(m.language ?? "English"),
      protection_mode: String(m.protection_mode ?? "spoiler_only"),
      is_active: Boolean(m.is_active),
      created_at: String(m.created_at),
    })),
    personalPlatforms: (uPlatRes.data ?? []).map((p: any) => ({
      platform_key: String(p.platform_key),
      is_enabled: Boolean(p.is_enabled),
      updated_at: String(p.updated_at),
    })),
    personalWebsites: (uSitesRes.data ?? []).map((w: any) => ({
      domain: String(w.domain),
      mode: String(w.mode ?? "protect"),
      website_level_block: Boolean(w.website_level_block),
    })),
    syncStatus: uSyncRes.data
      ? {
          synced_version: Number(uSyncRes.data.synced_version ?? 1),
          extension_version: String(uSyncRes.data.extension_version ?? "2.1.0"),
          status: String(uSyncRes.data.status ?? "synced"),
          last_synced_at: String(uSyncRes.data.last_synced_at),
        }
      : null,
  };
}

export async function fetchGlobalBlocklist(): Promise<GlobalBlocklistItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from("global_blocklist")
    .select("id,term,keyword,block_type,category,is_active,created_at")
    .order("created_at", { ascending: false });
  return (data ?? []) as GlobalBlocklistItem[];
}

export async function addGlobalBlocklistTerm(
  actorUserId: string,
  term: string,
  blockType: "keyword" | "domain" | "title" = "keyword"
): Promise<void> {
  if (!supabase) return;
  const clean = term.trim();
  if (!clean) return;
  const { error } = await supabase.from("global_blocklist").insert({
    term: clean,
    keyword: clean,
    block_type: blockType,
    category: "plot_twist",
    is_active: true,
    created_by: actorUserId,
  });
  if (error) throw new Error(error.message);
  await supabase.from("audit_logs").insert({
    actor_user_id: actorUserId,
    action: "GLOBAL_BLOCKLIST_ADDED",
    resource_type: "global_blocklist",
    resource_id: clean,
    details: { term: clean, block_type: blockType },
  });
}

export async function toggleGlobalBlocklistTerm(
  actorUserId: string,
  id: string,
  nextActive: boolean
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("global_blocklist")
    .update({ is_active: nextActive })
    .eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.from("audit_logs").insert({
    actor_user_id: actorUserId,
    action: "GLOBAL_BLOCKLIST_TOGGLED",
    resource_type: "global_blocklist",
    resource_id: id,
    details: { is_active: nextActive },
  });
}

export async function deleteGlobalBlocklistTerm(actorUserId: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("global_blocklist").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.from("audit_logs").insert({
    actor_user_id: actorUserId,
    action: "GLOBAL_BLOCKLIST_DELETED",
    resource_type: "global_blocklist",
    resource_id: id,
    details: {},
  });
}

export async function fetchAuditLogs(): Promise<AuditLogItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from("audit_logs")
    .select("id,actor_user_id,action,resource_type,resource_id,details,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []) as AuditLogItem[];
}

export async function fetchTwoWayAdminState(): Promise<{
  movies: AdminGlobalMovie[];
  platforms: AdminGlobalPlatform[];
  websites: AdminGlobalWebsite[];
  config: AdminGlobalConfig | null;
  history: AdminUpdateHistoryItem[];
  syncTelemetry: AdminSyncTelemetryItem[];
  feedback: AdminFeedbackItem[];
  liveActivity: LiveExtensionActivityItem[];
  globalLiveTotals: { pages: number; detected: number; blocked: number };
}> {
  if (!supabase) {
    return {
      movies: [],
      platforms: [],
      websites: [],
      config: null,
      history: [],
      syncTelemetry: [],
      feedback: [],
      liveActivity: [],
      globalLiveTotals: { pages: 0, detected: 0, blocked: 0 },
    };
  }
  const [mRes, pRes, wRes, cRes, hRes, sRes, fRes, liveHistRes, aggAllRes, usersMapRes] =
    await Promise.all([
      supabase.from("global_movie_blacklist").select("*").order("updated_at", { ascending: false }),
      supabase.from("global_platform_settings").select("*").order("display_name"),
      supabase.from("global_website_settings").select("*").order("domain"),
      supabase.from("global_protection_settings").select("*").eq("id", "default").maybeSingle(),
      supabase
        .from("global_update_history")
        .select("*")
        .order("version_number", { ascending: false })
        .limit(25),
      supabase.from("extension_sync_status").select("*").order("last_synced_at", { ascending: false }),
      supabase
        .from("detection_feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("detection_history")
        .select("id,user_id,domain,mode,item_count,spoiler_count,blocked_count,created_at")
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("aggregated_statistics")
        .select("pages_protected,spoilers_detected,spoilers_blocked"),
      supabase.from("users").select("id,email"),
    ]);

  const emailById = new Map<string, string>();
  for (const u of usersMapRes.data ?? []) {
    emailById.set(String(u.id), String(u.email));
  }

  const liveActivity: LiveExtensionActivityItem[] = (liveHistRes.data ?? []).map((r: any) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    user_email: emailById.get(String(r.user_id)) ?? String(r.user_id),
    domain: String(r.domain),
    mode: String(r.mode),
    item_count: Number(r.item_count ?? 0),
    spoiler_count: Number(r.spoiler_count ?? 0),
    blocked_count: Number(r.blocked_count ?? 0),
    created_at: String(r.created_at),
  }));

  const globalLiveTotals = (aggAllRes.data ?? []).reduce(
    (acc, r: any) => ({
      pages: acc.pages + Number(r.pages_protected ?? 0),
      detected: acc.detected + Number(r.spoilers_detected ?? 0),
      blocked: acc.blocked + Number(r.spoilers_blocked ?? 0),
    }),
    { pages: 0, detected: 0, blocked: 0 }
  );

  return {
    movies: (mRes.data ?? []) as AdminGlobalMovie[],
    platforms: (pRes.data ?? []) as AdminGlobalPlatform[],
    websites: (wRes.data ?? []) as AdminGlobalWebsite[],
    config: (cRes.data ?? null) as AdminGlobalConfig | null,
    history: (hRes.data ?? []) as AdminUpdateHistoryItem[],
    syncTelemetry: (sRes.data ?? []) as AdminSyncTelemetryItem[],
    feedback: (fRes.data ?? []) as AdminFeedbackItem[],
    liveActivity,
    globalLiveTotals,
  };
}

export async function upsertGlobalMovie(
  actorUserId: string,
  payload: Partial<AdminGlobalMovie> & { title: string }
): Promise<void> {
  if (!supabase) return;
  const row = {
    title: payload.title.trim(),
    original_title: payload.original_title?.trim() || null,
    alternative_titles: payload.alternative_titles ?? [],
    regional_titles: payload.regional_titles ?? [],
    transliterated_titles: payload.transliterated_titles ?? [],
    spelling_variations: payload.spelling_variations ?? [],
    character_names: payload.character_names ?? [],
    movie_aliases: payload.movie_aliases ?? [],
    language: payload.language?.trim() || "English",
    release_year: payload.release_year ?? null,
    release_date: payload.release_date || null,
    content_type: payload.content_type ?? "movie",
    protection_mode: payload.protection_mode ?? "spoiler_only",
    is_mandatory: Boolean(payload.is_mandatory),
    is_active: payload.is_active ?? true,
    is_archived: payload.is_archived ?? false,
    created_by: actorUserId,
  };
  const { error } = payload.id
    ? await supabase.from("global_movie_blacklist").update(row).eq("id", payload.id)
    : await supabase.from("global_movie_blacklist").insert(row);
  if (error) throw new Error(error.message);
}

export async function updateGlobalMovieFlags(
  id: string,
  patch: Partial<Pick<AdminGlobalMovie, "is_active" | "is_archived" | "is_mandatory" | "protection_mode">>
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("global_movie_blacklist").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteGlobalMovie(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("global_movie_blacklist").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function updateGlobalPlatform(
  actorUserId: string,
  platformKey: string,
  patch: Partial<Pick<AdminGlobalPlatform, "is_globally_enabled" | "is_mandatory" | "default_mode">>
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("global_platform_settings")
    .update({ ...patch, updated_by: actorUserId })
    .eq("platform_key", platformKey);
  if (error) throw new Error(error.message);
}

export async function upsertGlobalWebsite(
  actorUserId: string,
  payload: Partial<AdminGlobalWebsite> & { domain: string; display_name: string }
): Promise<void> {
  if (!supabase) return;
  const row = {
    domain: payload.domain.trim().toLowerCase(),
    display_name: payload.display_name.trim(),
    protection_scope: payload.protection_scope ?? "both",
    default_blocking_enabled: Boolean(payload.default_blocking_enabled),
    is_mandatory: Boolean(payload.is_mandatory),
    is_active: payload.is_active ?? true,
    is_archived: payload.is_archived ?? false,
    created_by: actorUserId,
  };
  const { error } = payload.id
    ? await supabase.from("global_website_settings").update(row).eq("id", payload.id)
    : await supabase.from("global_website_settings").upsert(row, { onConflict: "domain" });
  if (error) throw new Error(error.message);
}

export async function updateGlobalProtectionConfig(
  actorUserId: string,
  patch: Partial<AdminGlobalConfig>
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("global_protection_settings")
    .update({ ...patch, updated_by: actorUserId })
    .eq("id", "default");
  if (error) throw new Error(error.message);
}

export async function publishGlobalUpdateRpc(
  summary: string,
  changeType = "global_publish"
): Promise<number> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("publish_global_update", {
    p_summary: summary || "Published global protection update",
    p_change_type: changeType,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 1);
}

export async function reviewDetectionFeedback(
  actorUserId: string,
  feedbackId: string,
  reviewStatus: "valid" | "invalid" | "resolved",
  notes: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from("detection_feedback")
    .update({
      review_status: reviewStatus,
      reviewed_by: actorUserId,
      reviewed_at: new Date().toISOString(),
      admin_resolution_notes: notes,
    })
    .eq("id", feedbackId);
  if (error) throw new Error(error.message);
}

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
      total_scans: historyRows.length,
      total_spoilers_detected: historyRows.reduce((s, r) => s + r.spoiler_count, 0),
      total_spoilers_blocked: historyRows.reduce((s, r) => s + r.blocked_count, 0),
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

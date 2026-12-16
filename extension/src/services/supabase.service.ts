import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type {
  ContentKind,
  CustomKeywordRule,
  GlobalMovieRecord,
  GlobalPlatformSetting,
  GlobalProtectionSettings,
  GlobalWebsiteSetting,
  MovieProtectionMode,
  SensitivityLevel,
  TwoWayPolicyBundle,
  UserMovieRecord,
  UserPlatformPreference,
  UserWebsitePreference,
  WatchlistEntry,
  WebsiteRule,
} from "@anti-spoilix/shared";
import type { ExtensionSettings } from "../types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ""
).trim();

const memoryFallback = new Map<string, string>();

const mv3StorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([key], (res) => {
          const val = res[key];
          resolve(typeof val === "string" ? val : null);
        });
      });
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
    return memoryFallback.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [key]: value }, () => resolve());
      });
    }
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
      return;
    }
    memoryFallback.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.remove([key], () => resolve());
      });
    }
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
      return;
    }
    memoryFallback.delete(key);
  },
};

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: mv3StorageAdapter,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

export interface SupabaseAuthResult {
  userId: string;
  accessToken: string | null;
  email: string;
  displayName: string;
  role: string;
  confirmationRequired?: boolean;
}

export async function supabaseSignIn(email: string, password: string): Promise<SupabaseAuthResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase URL / Publishable key not configured.");
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.user || !data.session) {
    throw new Error(error?.message || "Invalid email or password.");
  }
  const { data: userRow } = await client
    .from("users")
    .select("display_name,role")
    .eq("id", data.user.id)
    .maybeSingle();
  const metaName =
    userRow?.display_name ??
    (typeof data.user.user_metadata?.display_name === "string"
      ? data.user.user_metadata.display_name
      : data.user.email?.split("@")[0] ?? "User");
  return {
    userId: data.user.id,
    accessToken: data.session.access_token,
    email: data.user.email ?? email.trim().toLowerCase(),
    displayName: String(metaName),
    role: String(userRow?.role ?? "USER"),
  };
}

export async function supabaseSignUp(
  email: string,
  password: string,
  displayName: string
): Promise<SupabaseAuthResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase URL / Publishable key not configured.");
  const cleanName = displayName.trim() || email.split("@")[0];
  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { display_name: cleanName },
    },
  });
  if (error || !data.user) {
    throw new Error(error?.message || "Registration failed.");
  }

  let session = data.session;
  // If Supabase returned no session despite auto-confirm DB trigger, sign in immediately
  if (!session) {
    const loginRes = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (loginRes.data?.session) {
      session = loginRes.data.session;
    }
  }

  return {
    userId: data.user.id,
    accessToken: session?.access_token ?? null,
    email: data.user.email ?? email.trim().toLowerCase(),
    displayName: cleanName,
    role:
      (data.user.email ?? "").trim().toLowerCase() === "pavansaikavati246@gmail.com"
        ? "SUPER_ADMIN"
        : "USER",
    confirmationRequired: !session,
  };
}

export async function supabaseSignOut(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function getActiveSupabaseAuth(): Promise<{
  userId: string;
  accessToken: string;
  email: string | null;
} | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const session = data?.session;
  if (!session?.user || !session.access_token) return null;
  return {
    userId: session.user.id,
    accessToken: session.access_token,
    email: session.user.email ?? null,
  };
}

export interface SupabaseSyncBundle {
  settingsPatch: Partial<ExtensionSettings>;
  watchlist: WatchlistEntry[];
  twoWayPatch: Partial<TwoWayPolicyBundle>;
  cloudStats: {
    spoilers_detected: number;
    spoilers_blocked: number;
    pages_protected: number;
  };
}

export async function fetchGlobalProtectionFromSupabase(): Promise<
  Pick<TwoWayPolicyBundle, "globalSettings" | "globalMovies" | "globalPlatforms" | "globalWebsites"> | null
> {
  const client = getSupabaseClient();
  if (!client) return null;

  const [gsRes, gmRes, gpRes, gwRes] = await Promise.all([
    client.from("global_protection_settings").select("*").eq("id", "default").maybeSingle(),
    client
      .from("global_movie_blacklist")
      .select("*")
      .eq("is_active", true)
      .eq("is_archived", false)
      .order("updated_at", { ascending: false }),
    client.from("global_platform_settings").select("*").order("display_name"),
    client
      .from("global_website_settings")
      .select("*")
      .eq("is_active", true)
      .eq("is_archived", false)
      .order("domain"),
  ]);

  if (gsRes.error && gmRes.error) return null;

  return {
    globalSettings: (gsRes.data ?? {
      id: "default",
      global_spoiler_detection: true,
      default_protection_mode: "spoiler_only",
      default_severity_level: "medium",
      default_blur_intensity_px: 14,
      default_warning_enabled: true,
      supported_categories: [],
      mandatory_enforce_global_movies: true,
      mandatory_enforce_complete_mode: false,
      mandatory_block_configured_sites: false,
      global_version: 1,
      last_published_at: new Date().toISOString(),
    }) as GlobalProtectionSettings,
    globalMovies: (gmRes.data ?? []) as GlobalMovieRecord[],
    globalPlatforms: (gpRes.data ?? []) as GlobalPlatformSetting[],
    globalWebsites: (gwRes.data ?? []) as GlobalWebsiteSetting[],
  };
}

export async function fetchSupabaseSyncBundle(userId: string): Promise<SupabaseSyncBundle | null> {
  const client = getSupabaseClient();
  if (!client || !userId) return null;

  const [
    userRes,
    profileRes,
    prefRes,
    rulesRes,
    kwRes,
    sitesRes,
    blockRes,
    spoilersRes,
    wlRes,
    progRes,
    aggRes,
    globalBundle,
    userMoviesRes,
    userPlatRes,
  ] = await Promise.all([
    client.from("users").select("email,display_name,role").eq("id", userId).maybeSingle(),
    client.from("user_profiles").select("preferred_language,bio").eq("user_id", userId).maybeSingle(),
    client
      .from("user_preferences")
      .select("theme,blur_intensity_px,show_warning_badge")
      .eq("user_id", userId)
      .maybeSingle(),
    client
      .from("protection_rules")
      .select(
        "enabled,sensitivity,auto_blur,blur_intensity_px,protect_untracked_spoilers,strict_rewatch_mode,use_local_fallback,default_movie_mode,warning_enabled"
      )
      .eq("user_id", userId)
      .maybeSingle(),
    client.from("custom_keywords").select("keyword,is_regex").eq("user_id", userId).order("created_at"),
    client
      .from("protected_websites")
      .select("id,user_id,domain,mode,website_level_block")
      .eq("user_id", userId)
      .order("created_at"),
    client.from("global_blocklist").select("keyword,term").eq("is_active", true),
    client
      .from("spoilers")
      .select("keyword,movie")
      .eq("is_blocked", true)
      .not("keyword", "is", null),
    client
      .from("user_watchlists")
      .select("id,content_id,status,added_at,updated_at,content_catalog(title,media_type)")
      .eq("user_id", userId)
      .order("added_at", { ascending: false }),
    client
      .from("user_content_progress")
      .select("content_id,current_season,current_episode,is_completed")
      .eq("user_id", userId),
    client
      .from("aggregated_statistics")
      .select("spoilers_detected,spoilers_blocked,pages_protected")
      .eq("user_id", userId),
    fetchGlobalProtectionFromSupabase(),
    client
      .from("user_movie_blacklist")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    client
      .from("user_platform_preferences")
      .select("*")
      .eq("user_id", userId),
  ]);

  const progressMap = new Map<
    string,
    { current_season: number; current_episode: number; is_completed: boolean }
  >();
  for (const p of progRes.data ?? []) {
    progressMap.set(String(p.content_id), {
      current_season: Number(p.current_season ?? 1),
      current_episode: Number(p.current_episode ?? 0),
      is_completed: Boolean(p.is_completed),
    });
  }

  const watchlist: WatchlistEntry[] = (wlRes.data ?? []).map((row: any) => {
    const cat = Array.isArray(row.content_catalog) ? row.content_catalog[0] : row.content_catalog;
    const prog = progressMap.get(String(row.content_id));
    return {
      id: String(row.id),
      content_id: String(row.content_id),
      title: String(cat?.title ?? "Untitled"),
      media_type: (cat?.media_type ?? "tv") as WatchlistEntry["media_type"],
      status: (row.status ?? "watching") as WatchlistEntry["status"],
      current_season: prog?.current_season ?? 1,
      current_episode: prog?.current_episode ?? 0,
      is_completed: prog?.is_completed ?? false,
      updated_at: String(row.updated_at ?? row.added_at ?? new Date().toISOString()),
    };
  });

  const rules = rulesRes.data;
  const prefs = prefRes.data;
  const mergedBlockTerms = new Set<string>();
  for (const b of blockRes.data ?? []) {
    const val = String(b.keyword ?? b.term ?? "").trim();
    if (val) mergedBlockTerms.add(val);
  }
  for (const s of spoilersRes.data ?? []) {
    const val = String(s.keyword ?? "").trim();
    if (val) mergedBlockTerms.add(val);
  }

  const settingsPatch: Partial<ExtensionSettings> = {
    userId,
    ...(userRes.data?.email ? { userEmail: String(userRes.data.email) } : {}),
    ...(userRes.data?.display_name ? { displayName: String(userRes.data.display_name) } : {}),
    ...(userRes.data?.role ? { userRole: String(userRes.data.role) } : {}),
    ...(profileRes.data
      ? {
          preferredLanguage: String(profileRes.data.preferred_language ?? "en"),
          bio: String(profileRes.data.bio ?? ""),
        }
      : {}),
    ...(prefs
      ? {
          theme: (prefs.theme === "light" ? "light" : "dark") as "dark" | "light",
          showWarningBadge: Boolean(prefs.show_warning_badge),
          blur_intensity_px: Number(prefs.blur_intensity_px ?? 12),
        }
      : {}),
    ...(rules
      ? {
          enabled: Boolean(rules.enabled),
          sensitivity: (rules.sensitivity ?? "medium") as SensitivityLevel,
          auto_blur: Boolean(rules.auto_blur),
          blur_intensity_px: Number(rules.blur_intensity_px ?? prefs?.blur_intensity_px ?? 12),
          protect_untracked_spoilers: Boolean(rules.protect_untracked_spoilers),
          strict_rewatch_mode: Boolean(rules.strict_rewatch_mode),
          use_local_fallback: Boolean(rules.use_local_fallback),
        }
      : {}),
    custom_keywords: (kwRes.data ?? []).map((k: any) => ({
      keyword: String(k.keyword),
      is_regex: Boolean(k.is_regex),
    })) as CustomKeywordRule[],
    protected_websites: (sitesRes.data ?? []).map((s: any) => ({
      domain: String(s.domain),
      mode: s.mode as WebsiteRule["mode"],
    })),
    globalBlocklist: [...mergedBlockTerms],
  };

  const cloudStats = (aggRes.data ?? []).reduce(
    (acc, row: any) => ({
      spoilers_detected: acc.spoilers_detected + Number(row.spoilers_detected ?? 0),
      spoilers_blocked: acc.spoilers_blocked + Number(row.spoilers_blocked ?? 0),
      pages_protected: acc.pages_protected + Number(row.pages_protected ?? 0),
    }),
    { spoilers_detected: 0, spoilers_blocked: 0, pages_protected: 0 }
  );

  const twoWayPatch: Partial<TwoWayPolicyBundle> = {
    ...(globalBundle ?? {}),
    personalMovies: (userMoviesRes.data ?? []) as UserMovieRecord[],
    personalPlatformPrefs: (userPlatRes.data ?? []) as UserPlatformPreference[],
    personalWebsitePrefs: (sitesRes.data ?? []).map((s: any) => ({
      id: s.id ? String(s.id) : undefined,
      user_id: s.user_id ? String(s.user_id) : userId,
      domain: String(s.domain),
      mode: (s.mode ?? "protect") as UserWebsitePreference["mode"],
      website_level_block: Boolean(s.website_level_block),
    })),
    personalProtectionEnabled: Boolean(rules?.enabled ?? true),
    personalSensitivity: (rules?.sensitivity ?? "medium") as SensitivityLevel,
    personalDefaultMode: (rules?.default_movie_mode ?? "spoiler_only") as MovieProtectionMode,
    personalWarningEnabled: Boolean(rules?.warning_enabled ?? true),
    personalBlurPx: Number(rules?.blur_intensity_px ?? prefs?.blur_intensity_px ?? 12),
  };

  if (globalBundle?.globalSettings?.global_version) {
    void client.from("extension_sync_status").upsert(
      {
        user_id: userId,
        synced_version: Number(globalBundle.globalSettings.global_version),
        extension_version: "2.1.0",
        client_platform: "chrome_mv3",
        status: "synced",
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  }

  return { settingsPatch, watchlist, twoWayPatch, cloudStats };
}

export async function searchCatalogInSupabase(query: string): Promise<
  Array<{
    id: string;
    title: string;
    media_type: "movie" | "tv" | "anime" | "book";
    overview?: string | null;
    total_seasons: number;
    total_episodes: number;
    metadata_source: string;
  }>
> {
  const client = getSupabaseClient();
  if (!client || !query.trim()) return [];
  const { data } = await client
    .from("content_catalog")
    .select("id,title,media_type,overview,total_seasons,total_episodes,metadata_source")
    .ilike("title", `%${query.trim()}%`)
    .limit(15);
  return (data ?? []).map((row: any) => ({
    id: String(row.id),
    title: String(row.title),
    media_type: (row.media_type ?? "movie") as "movie" | "tv" | "anime" | "book",
    overview: row.overview ? String(row.overview) : null,
    total_seasons: Number(row.total_seasons ?? 1),
    total_episodes: Number(row.total_episodes ?? 1),
    metadata_source: String(row.metadata_source ?? "supabase"),
  }));
}

export async function syncSettingsToSupabase(
  userId: string,
  settings: ExtensionSettings
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;

  await Promise.all([
    client.from("protection_rules").upsert(
      {
        user_id: userId,
        enabled: settings.enabled,
        sensitivity: settings.sensitivity,
        auto_blur: settings.auto_blur,
        blur_intensity_px: settings.blur_intensity_px,
        protect_untracked_spoilers: settings.protect_untracked_spoilers,
        strict_rewatch_mode: settings.strict_rewatch_mode,
        use_local_fallback: settings.use_local_fallback,
      },
      { onConflict: "user_id" }
    ),
    client.from("user_preferences").upsert(
      {
        user_id: userId,
        theme: settings.theme,
        blur_intensity_px: Math.max(4, Math.min(32, settings.blur_intensity_px)),
        show_warning_badge: settings.showWarningBadge,
      },
      { onConflict: "user_id" }
    ),
  ]);

  // Synchronize custom_keywords under user RLS
  const { data: existingKws } = await client
    .from("custom_keywords")
    .select("id,keyword")
    .eq("user_id", userId);
  const desiredKws = new Map(
    settings.custom_keywords.map((k) => [k.keyword.trim().toLowerCase(), k])
  );
  const existingKwMap = new Map(
    (existingKws ?? []).map((k: any) => [String(k.keyword).trim().toLowerCase(), String(k.id)])
  );

  const toDeleteKwIds = [...existingKwMap.entries()]
    .filter(([kwLower]) => !desiredKws.has(kwLower))
    .map(([, id]) => id);
  if (toDeleteKwIds.length > 0) {
    await client.from("custom_keywords").delete().in("id", toDeleteKwIds);
  }
  const toInsertKws = [...desiredKws.entries()]
    .filter(([kwLower]) => !existingKwMap.has(kwLower))
    .map(([, k]) => ({
      user_id: userId,
      keyword: k.keyword.trim(),
      is_regex: Boolean(k.is_regex),
    }));
  if (toInsertKws.length > 0) {
    await client.from("custom_keywords").insert(toInsertKws);
  }

  // Synchronize protected_websites under user RLS
  const { data: existingSites } = await client
    .from("protected_websites")
    .select("id,domain")
    .eq("user_id", userId);
  const desiredSites = new Map(
    settings.protected_websites.map((s) => [s.domain.trim().toLowerCase(), s])
  );
  const existingSiteMap = new Map(
    (existingSites ?? []).map((s: any) => [String(s.domain).trim().toLowerCase(), String(s.id)])
  );

  const toDeleteSites = [...existingSiteMap.entries()]
    .filter(([d]) => !desiredSites.has(d))
    .map(([, id]) => id);
  if (toDeleteSites.length > 0) {
    await client.from("protected_websites").delete().in("id", toDeleteSites);
  }
  for (const [domainLower, site] of desiredSites.entries()) {
    await client.from("protected_websites").upsert(
      { user_id: userId, domain: domainLower, mode: site.mode },
      { onConflict: "user_id,domain" }
    );
  }
}

export async function updateUserProfileInSupabase(
  userId: string,
  payload: { display_name: string; preferred_language: string; bio: string }
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const cleanName = payload.display_name.trim().slice(0, 120);
  if (cleanName) {
    await client.from("users").update({ display_name: cleanName }).eq("id", userId);
  }
  await client.from("user_profiles").upsert(
    {
      user_id: userId,
      preferred_language: payload.preferred_language.trim() || "en",
      bio: payload.bio.trim().slice(0, 500),
    },
    { onConflict: "user_id" }
  );
}

export async function addWatchlistToSupabase(
  userId: string,
  contentId: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  await client
    .from("user_watchlists")
    .upsert({ user_id: userId, content_id: contentId, status: "watching" }, { onConflict: "user_id,content_id" });
  await client.from("user_content_progress").upsert(
    { user_id: userId, content_id: contentId, current_season: 1, current_episode: 0, is_completed: false },
    { onConflict: "user_id,content_id" }
  );
}

export async function updateProgressInSupabase(
  userId: string,
  contentId: string,
  payload: { current_season: number; current_episode: number; is_completed: boolean; status: string }
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  await client.from("user_content_progress").upsert(
    {
      user_id: userId,
      content_id: contentId,
      current_season: payload.current_season,
      current_episode: payload.current_episode,
      is_completed: payload.is_completed,
    },
    { onConflict: "user_id,content_id" }
  );
  await client
    .from("user_watchlists")
    .update({ status: payload.is_completed ? "completed" : payload.status })
    .eq("user_id", userId)
    .eq("content_id", contentId);
}

export async function removeWatchlistFromSupabase(
  userId: string,
  watchlistId: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  await client.from("user_watchlists").delete().eq("id", watchlistId).eq("user_id", userId);
}

export async function addSpoilerInSupabase(
  userId: string,
  keyword: string,
  movie: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const kw = keyword.trim().slice(0, 200);
  const mv = movie.trim().slice(0, 300);
  if (!kw || !mv) return;

  const { error } = await client.from("spoilers").insert({
    user_id: userId,
    keyword: kw,
    movie: mv,
    title: mv,
    content_snippet: `User-reported spoiler keyword "${kw}" for ${mv}`,
    category: "plot_twist",
    severity: "potential_spoiler",
    is_blocked: true,
  });
  if (error) throw new Error(error.message);

  // Also ensure the reporter has it in their personal custom_keywords
  await client
    .from("custom_keywords")
    .upsert({ user_id: userId, keyword: kw, is_regex: false }, { onConflict: "user_id,keyword" });
}

export function subscribeToUserRealtime(
  userId: string,
  onChange: () => void
): () => void {
  const client = getSupabaseClient();
  if (!client || !userId) return () => {};

  void client.auth.getSession().then(({ data }) => {
    if (data?.session?.access_token) {
      void client.realtime.setAuth(data.session.access_token);
    }
  });

  const channel: RealtimeChannel = client
    .channel(`anti-spoilix-user-${userId}-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "custom_keywords", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "protection_rules", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_watchlists", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_content_progress", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_preferences", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_profiles", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "global_blocklist" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "spoilers" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "global_movie_blacklist" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "global_platform_settings" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "global_website_settings" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "global_protection_settings" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_movie_blacklist", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_platform_preferences", filter: `user_id=eq.${userId}` },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "protected_websites", filter: `user_id=eq.${userId}` },
      onChange
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function addUserMovieInSupabase(
  userId: string,
  payload: {
    title: string;
    language: string;
    release_year?: number | null;
    content_type?: ContentKind;
    alternative_titles?: string[];
    regional_titles?: string[];
    character_names?: string[];
    protection_mode: MovieProtectionMode;
    global_movie_id?: string | null;
  }
): Promise<UserMovieRecord> {
  const client = getSupabaseClient();
  if (!client || !userId) throw new Error("Sign in required to save personal movies.");
  const row = {
    user_id: userId,
    global_movie_id: payload.global_movie_id ?? null,
    title: payload.title.trim(),
    language: payload.language.trim() || "English",
    release_year: payload.release_year ?? null,
    content_type: payload.content_type ?? "movie",
    alternative_titles: payload.alternative_titles ?? [],
    regional_titles: payload.regional_titles ?? [],
    character_names: payload.character_names ?? [],
    protection_mode: payload.protection_mode,
    is_active: true,
  };
  const { data, error } = await client
    .from("user_movie_blacklist")
    .upsert(row, { onConflict: "user_id,title" })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Failed to save personal movie.");
  return data as UserMovieRecord;
}

export async function updateUserMovieInSupabase(
  userId: string,
  movieId: string,
  patch: Partial<Pick<UserMovieRecord, "is_active" | "protection_mode">>
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const { error } = await client
    .from("user_movie_blacklist")
    .update(patch)
    .eq("id", movieId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function deleteUserMovieInSupabase(
  userId: string,
  movieId: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const { error } = await client
    .from("user_movie_blacklist")
    .delete()
    .eq("id", movieId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function setUserPlatformPreferenceInSupabase(
  userId: string,
  platformKey: string,
  isEnabled: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) throw new Error("Sign in required.");
  const { error } = await client
    .from("user_platform_preferences")
    .upsert(
      { user_id: userId, platform_key: platformKey, is_enabled: isEnabled },
      { onConflict: "user_id,platform_key" }
    );
  if (error) throw new Error(error.message);
}

export async function setUserWebsitePreferenceInSupabase(
  userId: string,
  domain: string,
  mode: "protect" | "whitelist" | "block" | "allowlist" | "strict",
  websiteLevelBlock: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) throw new Error("Sign in required.");
  const dbMode =
    mode === "whitelist" || mode === "allowlist"
      ? "allowlist"
      : mode === "block" || mode === "strict" || websiteLevelBlock
        ? "strict"
        : "protect";
  const { error } = await client
    .from("protected_websites")
    .upsert(
      {
        user_id: userId,
        domain: domain.trim().toLowerCase(),
        mode: dbMode,
        website_level_block: websiteLevelBlock,
      },
      { onConflict: "user_id,domain" }
    );
  if (error) throw new Error(error.message);
}

export async function recordPageProtectedInSupabase(
  userId: string,
  domain: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const statDate = new Date().toISOString().slice(0, 10);

  const { data: existing } = await client
    .from("aggregated_statistics")
    .select("pages_protected,items_analyzed,spoilers_detected,spoilers_blocked")
    .eq("user_id", userId)
    .eq("stat_date", statDate)
    .eq("domain", "_all_")
    .maybeSingle();

  await Promise.all([
    client.from("aggregated_statistics").upsert(
      {
        user_id: userId,
        stat_date: statDate,
        domain: "_all_",
        pages_protected: Number(existing?.pages_protected ?? 0) + 1,
        items_analyzed: Number(existing?.items_analyzed ?? 0),
        spoilers_detected: Number(existing?.spoilers_detected ?? 0),
        spoilers_blocked: Number(existing?.spoilers_blocked ?? 0),
      },
      { onConflict: "user_id,stat_date,domain" }
    ),
    client.from("extension_sync_status").upsert(
      {
        user_id: userId,
        extension_version: "2.1.0",
        client_platform: "chrome_mv3",
        status: "synced",
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    ),
    client
      .from("users")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", userId),
  ]);
  void domain;
}

export async function recordLiveExtensionScanInSupabase(
  userId: string,
  payload: {
    domain: string;
    mode: "cloud_ai" | "local_fallback" | "cached";
    modelVersion: string;
    itemCount: number;
    spoilerCount: number;
    blockedCount: number;
    latencyMs: number;
    blockedItems: Array<{
      fingerprint: string;
      movieTitle?: string | null;
      category: string;
      severity: string;
      snippet: string;
      reason: string;
    }>;
  }
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId || payload.itemCount <= 0) return;

  const statDate = new Date().toISOString().slice(0, 10);
  const reqId = `ext_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const [{ data: existing }] = await Promise.all([
    client
      .from("aggregated_statistics")
      .select("pages_protected,items_analyzed,spoilers_detected,spoilers_blocked")
      .eq("user_id", userId)
      .eq("stat_date", statDate)
      .eq("domain", "_all_")
      .maybeSingle(),
    client.from("detection_history").insert({
      user_id: userId,
      request_id: reqId,
      domain: (payload.domain || "web").slice(0, 255),
      model_version: (payload.modelVersion || "calibrated_linear_svm").slice(0, 64),
      mode: payload.mode,
      item_count: payload.itemCount,
      spoiler_count: payload.spoilerCount,
      blocked_count: payload.blockedCount,
      latency_ms: Math.max(0, Math.round(payload.latencyMs)),
    }),
  ]);

  const tasks: Array<PromiseLike<unknown>> = [
    client.from("aggregated_statistics").upsert(
      {
        user_id: userId,
        stat_date: statDate,
        domain: "_all_",
        pages_protected: Number(existing?.pages_protected ?? 0),
        items_analyzed: Number(existing?.items_analyzed ?? 0) + payload.itemCount,
        spoilers_detected: Number(existing?.spoilers_detected ?? 0) + payload.spoilerCount,
        spoilers_blocked: Number(existing?.spoilers_blocked ?? 0) + payload.blockedCount,
      },
      { onConflict: "user_id,stat_date,domain" }
    ),
    client.from("extension_sync_status").upsert(
      {
        user_id: userId,
        extension_version: "2.1.0",
        client_platform: "chrome_mv3",
        status: "synced",
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    ),
  ];

  if (payload.blockedItems.length > 0) {
    const rows = payload.blockedItems.slice(0, 5).map((item) => ({
      user_id: userId,
      movie: item.movieTitle ? item.movieTitle.slice(0, 300) : null,
      title: (item.movieTitle || payload.domain || "Detected Spoiler").slice(0, 300),
      keyword: item.movieTitle ? item.movieTitle.slice(0, 200) : null,
      content_snippet: item.snippet.slice(0, 400),
      text_fingerprint: item.fingerprint.slice(0, 128),
      category: item.category || "plot_twist",
      severity: item.severity || "potential_spoiler",
      source_domain: (payload.domain || "web").slice(0, 255),
      is_blocked: true,
    }));
    tasks.push(client.from("spoilers").insert(rows));
  }

  await Promise.all(tasks);
}

export async function submitFeedbackToSupabase(
  userId: string,
  payload: {
    fingerprint: string;
    domain: string;
    feedback_type: string;
    movie_title?: string;
    predicted_severity?: string;
    actual_expectation?: string;
    notes?: string;
  }
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !userId) return;
  const { error } = await client.from("detection_feedback").insert({
    user_id: userId,
    text_fingerprint: payload.fingerprint || "manual_report",
    domain: payload.domain || "web",
    feedback_type: payload.feedback_type,
    movie_title: payload.movie_title ?? null,
    predicted_severity: payload.predicted_severity ?? null,
    actual_expectation: payload.actual_expectation ?? null,
    notes: payload.notes ?? null,
    review_status: "pending",
  });
  if (error) throw new Error(error.message);
}

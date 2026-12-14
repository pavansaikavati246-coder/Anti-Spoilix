import type {
  AuthResponse,
  BatchDetectionRequest,
  BatchDetectionResponse,
  FeedbackSubmission,
  ProtectionRulesConfig,
  WatchlistEntry,
} from "@anti-spoilix/shared";

async function req<T>(
  apiBaseUrl: string,
  path: string,
  authToken?: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const resp = await fetch(`${apiBaseUrl.replace(/\/$/, "")}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    if (resp.status === 204) return undefined as T;
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(String(data?.error?.message || data?.detail || `HTTP ${resp.status}`));
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loginAccount(
  apiBaseUrl: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  return req<AuthResponse>(apiBaseUrl, "/auth/login", null, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerAccount(
  apiBaseUrl: string,
  email: string,
  password: string,
  display_name: string,
  analytics_opt_in = true
): Promise<AuthResponse> {
  return req<AuthResponse>(apiBaseUrl, "/auth/register", null, {
    method: "POST",
    body: JSON.stringify({ email, password, display_name, analytics_opt_in }),
  });
}

export async function probeBackendModelHealth(apiBaseUrl: string): Promise<{
  reachable: boolean;
  model_loaded: boolean;
  model_version: string | null;
  algorithm: string | null;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const rootUrl = apiBaseUrl.replace(/\/api\/v1\/?$/, "");
    const resp = await fetch(`${rootUrl}/health`, { signal: controller.signal });
    if (!resp.ok) throw new Error("Unhealthy");
    const data = await resp.json();
    const inf = data?.inference ?? {};
    return {
      reachable: true,
      model_loaded: Boolean(inf.model_loaded),
      model_version: inf.model_version ?? null,
      algorithm: inf.algorithm ?? null,
    };
  } catch {
    return { reachable: false, model_loaded: false, model_version: null, algorithm: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function postBatchDetection(
  apiBaseUrl: string,
  authToken: string,
  payload: BatchDetectionRequest
): Promise<BatchDetectionResponse> {
  return req<BatchDetectionResponse>(apiBaseUrl, "/detection/batch", authToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchRemoteProtectionRules(
  apiBaseUrl: string,
  authToken: string
): Promise<ProtectionRulesConfig> {
  return req<ProtectionRulesConfig>(apiBaseUrl, "/protection/rules", authToken);
}

export async function pushRemoteProtectionRules(
  apiBaseUrl: string,
  authToken: string,
  rules: ProtectionRulesConfig
): Promise<ProtectionRulesConfig> {
  return req<ProtectionRulesConfig>(apiBaseUrl, "/protection/rules", authToken, {
    method: "PUT",
    body: JSON.stringify(rules),
  });
}

export interface CatalogSearchItem {
  id: string;
  media_type: string;
  title: string;
  overview?: string | null;
  total_seasons: number;
  metadata_source: string;
}

export async function searchCatalogApi(
  apiBaseUrl: string,
  authToken: string,
  query: string
): Promise<CatalogSearchItem[]> {
  const params = new URLSearchParams({ q: query, media_type: "all" });
  return req<CatalogSearchItem[]>(
    apiBaseUrl,
    `/catalog/search?${params.toString()}`,
    authToken
  );
}

export async function fetchSuggestionsApi(
  apiBaseUrl: string,
  authToken: string
): Promise<{ suggested_titles: string[]; suggested_keyword: string; suggested_domain: string }> {
  return req(apiBaseUrl, "/catalog/suggestions", authToken);
}

export async function fetchWatchlistApi(
  apiBaseUrl: string,
  authToken: string
): Promise<WatchlistEntry[]> {
  return req<WatchlistEntry[]>(apiBaseUrl, "/watchlist", authToken);
}

export async function addWatchlistApi(
  apiBaseUrl: string,
  authToken: string,
  contentId: string,
  mediaType: string
): Promise<WatchlistEntry> {
  return req<WatchlistEntry>(apiBaseUrl, "/watchlist", authToken, {
    method: "POST",
    body: JSON.stringify({ content_id: contentId, media_type: mediaType, status: "watching" }),
  });
}

export async function removeWatchlistApi(
  apiBaseUrl: string,
  authToken: string,
  watchlistId: string
): Promise<void> {
  await req<void>(apiBaseUrl, `/watchlist/${watchlistId}`, authToken, { method: "DELETE" });
}

export async function updateProgressApi(
  apiBaseUrl: string,
  authToken: string,
  contentId: string,
  payload: { current_season: number; current_episode: number; is_completed: boolean; status: string }
): Promise<WatchlistEntry> {
  return req<WatchlistEntry>(apiBaseUrl, `/progress/${contentId}`, authToken, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchAnalyticsOverviewApi(
  apiBaseUrl: string,
  authToken: string
): Promise<{
  pages_protected: number;
  items_analyzed: number;
  spoilers_detected: number;
  spoilers_blocked: number;
  active_watchlist_count: number;
  supported_websites_count: number;
  category_breakdown: Record<string, number>;
}> {
  return req(apiBaseUrl, "/analytics/overview", authToken);
}

export async function fetchDailyAnalyticsApi(
  apiBaseUrl: string,
  authToken: string,
  days = 30
): Promise<
  Array<{
    date: string;
    items_analyzed: number;
    spoilers_detected: number;
    spoilers_blocked: number;
  }>
> {
  return req(apiBaseUrl, `/analytics/daily?days=${days}`, authToken);
}

export async function fetchWebsiteAnalyticsApi(
  apiBaseUrl: string,
  authToken: string
): Promise<
  Array<{
    domain: string;
    items_analyzed: number;
    spoilers_detected: number;
    spoilers_blocked: number;
  }>
> {
  return req(apiBaseUrl, "/analytics/websites", authToken);
}

export async function fetchPublicStatsApi(apiBaseUrl: string): Promise<{
  catalog_titles: number;
  total_items_analyzed: number;
  total_spoilers_blocked: number;
  model_version: string | null;
  model_algorithm: string | null;
  test_accuracy: number | null;
  test_f1: number | null;
}> {
  return req(apiBaseUrl, "/public/stats", null);
}

export async function fetchDetectionHistoryApi(
  apiBaseUrl: string,
  authToken: string,
  limit = 40
): Promise<
  Array<{
    id: string;
    domain: string;
    severity: string;
    category: string;
    confidence: number;
    action_taken: string;
    reason: string;
    matched_title?: string | null;
    created_at: string;
  }>
> {
  return req(apiBaseUrl, `/detection/history?limit=${limit}`, authToken);
}

export async function postFeedback(
  apiBaseUrl: string,
  authToken: string,
  payload: FeedbackSubmission
): Promise<void> {
  await req(apiBaseUrl, "/feedback", authToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function eraseMyCloudData(
  apiBaseUrl: string,
  authToken: string
): Promise<void> {
  await req(apiBaseUrl, "/users/me/data", authToken, { method: "DELETE" });
}

export interface DatasetSampleItem {
  id: string;
  text: string;
  label: string;
  severity: string;
  category: string;
  language: string;
  content_title?: string | null;
  source: string;
  confidence: number;
  verified: boolean;
  gemini_rationale?: string | null;
  domain?: string | null;
  created_at: string;
}

export interface DatasetStats {
  total_samples: number;
  verified_samples: number;
  live_captured_samples: number;
  gemini_samples: number;
  by_source: Record<string, number>;
  by_label: Record<string, number>;
  by_language: Record<string, number>;
  gemini_configured: boolean;
  gemini_model: string;
  auto_capture_enabled: boolean;
}

export async function fetchDatasetStatsApi(apiBaseUrl: string): Promise<DatasetStats> {
  return req<DatasetStats>(apiBaseUrl, "/dataset/stats", null);
}

export async function fetchDatasetSamplesApi(
  apiBaseUrl: string,
  authToken: string,
  limit = 20
): Promise<DatasetSampleItem[]> {
  return req<DatasetSampleItem[]>(apiBaseUrl, `/dataset/samples?limit=${limit}`, authToken);
}

export async function expandDatasetWithGeminiApi(
  apiBaseUrl: string,
  authToken: string,
  payload: { topic: string; languages: string[]; count: number }
): Promise<{
  inserted_count: number;
  skipped_duplicates: number;
  total_samples: number;
  used_gemini: boolean;
  samples: DatasetSampleItem[];
}> {
  return req(apiBaseUrl, "/dataset/expand", authToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

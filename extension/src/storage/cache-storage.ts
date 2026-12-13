import type { DetectionDecision } from "@anti-spoilix/shared";
import { getStorageLocal, setStorageLocal } from "./chrome-storage";

const CACHE_KEY = "anti_spoilix_decision_cache";
const SAFE_OVERRIDES_KEY = "anti_spoilix_safe_fingerprints";
const MAX_ENTRIES = 300;
const TTL_MS = 10 * 60 * 1000;

interface CachedEntry {
  decision: DetectionDecision;
  expiresAt: number;
}

export async function getSafeFingerprints(): Promise<Set<string>> {
  const list = await getStorageLocal<string[]>(SAFE_OVERRIDES_KEY, []);
  return new Set(list);
}

export async function markFingerprintSafe(fingerprint: string): Promise<void> {
  const current = await getStorageLocal<string[]>(SAFE_OVERRIDES_KEY, []);
  if (!current.includes(fingerprint)) {
    const next = [...current.slice(-499), fingerprint];
    await setStorageLocal(SAFE_OVERRIDES_KEY, next);
  }
}

export async function getCachedDecisions(
  fingerprints: string[]
): Promise<Record<string, DetectionDecision>> {
  const store = await getStorageLocal<Record<string, CachedEntry>>(CACHE_KEY, {});
  const safeSet = await getSafeFingerprints();
  const now = Date.now();
  const hits: Record<string, DetectionDecision> = {};

  for (const fp of fingerprints) {
    if (safeSet.has(fp)) {
      hits[fp] = {
        element_id: "",
        fingerprint: fp,
        is_spoiler: false,
        severity: "non_spoiler",
        category: "none",
        confidence: 1,
        action: "allow",
        reason: "user_marked_safe",
        detected_entities: [],
        mode: "cached",
      };
      continue;
    }
    const entry = store[fp];
    if (entry && entry.expiresAt > now) {
      hits[fp] = { ...entry.decision, mode: "cached" };
    }
  }
  return hits;
}

export async function putCachedDecisions(
  decisions: DetectionDecision[]
): Promise<void> {
  const store = await getStorageLocal<Record<string, CachedEntry>>(CACHE_KEY, {});
  const now = Date.now();
  const next: Record<string, CachedEntry> = {};

  for (const [k, v] of Object.entries(store)) {
    if (v.expiresAt > now) {
      next[k] = v;
    }
  }
  for (const d of decisions) {
    next[d.fingerprint] = { decision: d, expiresAt: now + TTL_MS };
  }

  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) {
    for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) {
      delete next[k];
    }
  }
  await setStorageLocal(CACHE_KEY, next);
}

export async function clearDecisionCache(): Promise<void> {
  await setStorageLocal(CACHE_KEY, {});
}

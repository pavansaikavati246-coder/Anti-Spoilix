import type { FourTierSeverity, MovieProtectionMode, PolicySource } from "./policy";

export type SpoilerSeverity =
  | "non_spoiler"
  | "potential_spoiler"
  | "major_spoiler";

export type SpoilerCategory =
  | "none"
  | "plot_twist"
  | "character_death"
  | "ending_revelation"
  | "identity_revelation"
  | "episode_revelation";

export type ProtectionAction = "allow" | "blur" | "hide" | "warn" | "block_site";

export type ProtectionLevel = "MILD" | "MODERATE" | "HEAVY";

export type DetectionSourceMode = "cloud_ai" | "local_fallback" | "cached";

export interface DetectionTextItem {
  element_id: string;
  fingerprint: string;
  text: string;
  context_title?: string;
  url?: string;
}

export interface BatchDetectionRequest {
  domain: string;
  page_url?: string;
  page_title?: string;
  items: DetectionTextItem[];
}

export interface DetectionDecision {
  element_id: string;
  fingerprint: string;
  is_spoiler: boolean;
  severity: SpoilerSeverity;
  category: SpoilerCategory;
  confidence: number;
  action: ProtectionAction;
  reason: string;
  matched_title?: string | null;
  matched_season?: number | null;
  matched_episode?: number | null;
  detected_entities: string[];
  mode: DetectionSourceMode;
  detection_event_id?: string | null;
  policy_source?: PolicySource;
  protection_mode?: MovieProtectionMode;
  four_tier_severity?: FourTierSeverity;
  protection_level?: ProtectionLevel;
  mandatory_locked?: boolean;
  website_blocked?: boolean;
}

export interface BatchDetectionResponse {
  request_id: string;
  model_version: string;
  mode: DetectionSourceMode;
  latency_ms: number;
  decisions: DetectionDecision[];
}

export interface FeedbackSubmission {
  detection_event_id?: string;
  fingerprint: string;
  domain: string;
  feedback_type: "false_positive" | "false_negative" | "wrong_title" | "other";
  notes?: string;
}

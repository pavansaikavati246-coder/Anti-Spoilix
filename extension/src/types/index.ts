import type {
  DetectionDecision,
  ProtectionRulesConfig,
} from "@anti-spoilix/shared";

export type AIStatusState =
  | "cloud_ai_active"
  | "local_fallback"
  | "paused";

export interface ExtensionSettings extends ProtectionRulesConfig {
  apiBaseUrl: string;
  authToken: string | null;
  userId: string | null;
  userEmail: string | null;
  displayName: string | null;
  userRole: string;
  preferredLanguage?: string;
  bio?: string;
  globalBlocklist: string[];
  theme: "dark" | "light";
  showWarningBadge: boolean;
  telemetryOptIn: boolean;
  contextMenuEnabled: boolean;
  disabledCategories: string[];
}

export interface LocalProtectionStats {
  spoilersDetected: number;
  spoilersBlocked: number;
  pagesProtected: number;
  aiStatus: AIStatusState;
  modelVersion: string | null;
  modelAlgorithm: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface ExtensionMessage {
  type:
    | "DETECT_BATCH"
    | "GET_STATUS"
    | "SET_ENABLED"
    | "SET_SENSITIVITY"
    | "SET_PLATFORM_ENABLED"
    | "TOGGLE_SITE"
    | "SUBMIT_FEEDBACK"
    | "MARK_SAFE"
    | "SYNC_SETTINGS"
    | "INCREMENT_PAGE"
    | "CHECK_WEBSITE_POLICY";
  payload?: unknown;
}

export interface DetectBatchPayload {
  domain: string;
  pageUrl: string;
  pageTitle: string;
  items: Array<{
    element_id: string;
    fingerprint: string;
    text: string;
  }>;
}

export interface DetectBatchResult {
  decisions: DetectionDecision[];
  mode: "cloud_ai" | "local_fallback" | "cached";
  blurIntensityPx: number;
}

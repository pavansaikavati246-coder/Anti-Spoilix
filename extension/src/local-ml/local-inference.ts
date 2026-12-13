import type { DetectionDecision } from "@anti-spoilix/shared";
import type { ExtensionSettings } from "../types";
import { runLocalFallbackDetection } from "./fallback-detector";

export function inferLocally(
  items: Array<{ element_id: string; fingerprint: string; text: string }>,
  domain: string,
  settings: ExtensionSettings
): DetectionDecision[] {
  return runLocalFallbackDetection(items, domain, settings);
}

import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const WHATSAPP_DEFAULT_SELECTORS = [
  "[data-testid='msg-container']",
  "div.copyable-text",
  "div[role='row'] [data-testid='media-state-manager']",
];

export class WhatsAppAdapter implements SiteAdapter {
  readonly name = "whatsapp_web";
  readonly platformKey = "whatsapp_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return hostname === "web.whatsapp.com";
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Messages", "Image captions & previews", "Video previews"],
      limitationNote:
        "End-to-end encrypted messaging: text stays 100% local unless explicit telemetry consent is enabled.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("whatsapp_web", WHATSAPP_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1200);
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

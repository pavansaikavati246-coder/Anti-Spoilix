import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const SNAPCHAT_DEFAULT_SELECTORS = [
  "[data-testid='chat-message']",
  "div[role='listitem']",
  "a[href*='/spotlight/']",
  "div[class*='StoryCard']",
];

export class SnapchatAdapter implements SiteAdapter {
  readonly name = "snapchat_web";
  readonly platformKey = "snapchat_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return hostname === "snapchat.com" || hostname.endsWith(".snapchat.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Web chat messages", "Spotlight tiles", "Story previews"],
      limitationNote:
        "Ephemeral media canvases and WebRTC streams are browser-restricted; evaluates DOM captions and web story cards locally.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("snapchat_web", SNAPCHAT_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1200);
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

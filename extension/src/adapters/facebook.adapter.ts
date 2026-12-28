import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const FACEBOOK_DEFAULT_SELECTORS = [
  "div[role='article']",
  "div[data-ad-preview='message']",
  "div[data-pagelet*='FeedUnit']",
  "a[href*='/reel/']",
];

export class FacebookAdapter implements SiteAdapter {
  readonly name = "facebook";
  readonly platformKey = "facebook";

  matches(hostname: string): boolean {
    return hostname === "facebook.com" || hostname.endsWith(".facebook.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Feed posts", "Image posts", "Video posts & Reels", "Accessible captions"],
      limitationNote: "Dynamic obfuscated CSS classes are bypassed using ARIA role & dir='auto' selectors.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("facebook", FACEBOOK_DEFAULT_SELECTORS);
    const raw = querySelectorAllSafe(root, selectors).filter(
      (el) => el.querySelectorAll("div[role='article']").length <= 1
    );
    return deduplicateContainers(raw, 1600);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    querySelectorAllSafe(container, ["[data-ad-preview='message']", "[dir='auto']", "img[alt]"]).forEach(
      (el) => {
        add(el.innerText || el.textContent);
        add(el.getAttribute("alt"));
      }
    );
    if (parts.size === 0) add(container.innerText || container.textContent);
    return Array.from(parts).join(" • ").slice(0, 1800);
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

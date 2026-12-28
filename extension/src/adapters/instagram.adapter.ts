import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const INSTAGRAM_DEFAULT_CONTAINERS = [
  "main article",
  "div[role='dialog'] article",
  "main a[href*='/reel/']",
  "main a[href*='/reels/']",
  "main a[href*='/p/']",
  "main section div[role='presentation']",
  "section[role='dialog'] > div",
  "ul._a9ym li",
  "ul ul li",
  "div[role='dialog'] ul li",
];

/**
 * Comprehensive Instagram Adapter.
 * Protects individual posts, carousels, Reels thumbnails/previews, Explore tiles,
 * Stories dialogs, captions, and accessible comments without ever blurring the whole feed.
 */
export class InstagramAdapter implements SiteAdapter {
  readonly name = "instagram";
  readonly platformKey = "instagram";

  matches(hostname: string): boolean {
    return hostname === "instagram.com" || hostname.endsWith(".instagram.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: [
        "Home feed & carousel posts",
        "Reels thumbnails & previews",
        "Explore grid",
        "Captions & comments",
        "Accessible Stories dialogs",
      ],
      limitationNote:
        "Meta cross-origin CDN restricts direct canvas pixel reads on video frames; evaluates captions, alt-text, hashtags & same-origin posters.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("instagram", INSTAGRAM_DEFAULT_CONTAINERS);
    const raw = querySelectorAllSafe(root, selectors).filter((el) => {
      // Never target top-level main wrappers or containers holding multiple articles
      if (el.tagName === "MAIN" || el.querySelectorAll("article").length > 1) return false;
      return true;
    });

    return deduplicateContainers(raw, 1500);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };

    querySelectorAllSafe(container, [
      "h1",
      "h2",
      "span[dir='auto']",
      "div[dir='auto']",
      "figcaption",
      "a[href*='/explore/tags/']",
    ]).forEach((node) => add(node.innerText || node.textContent));

    container.querySelectorAll<HTMLImageElement>("img[alt]").forEach((img) => {
      add(img.getAttribute("alt"));
    });

    container.querySelectorAll<HTMLVideoElement>("video").forEach((vid) => {
      add(vid.getAttribute("aria-label"));
      add(vid.getAttribute("title"));
    });

    add(container.getAttribute("aria-label"));

    if (parts.size === 0) {
      add(container.innerText || container.textContent);
    }

    return Array.from(parts).join(" • ").slice(0, 1800);
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

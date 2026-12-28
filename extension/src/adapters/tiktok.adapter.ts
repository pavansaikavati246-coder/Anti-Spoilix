import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const TIKTOK_DEFAULT_SELECTORS = [
  "[data-e2e='recommend-list-item-container']",
  "[data-e2e='user-post-item']",
  "[data-e2e='search_top-item']",
  "[data-e2e='comment-level-1']",
  "[data-e2e='video-desc']",
];

export class TikTokAdapter implements SiteAdapter {
  readonly name = "tiktok";
  readonly platformKey = "tiktok";

  matches(hostname: string): boolean {
    return hostname === "tiktok.com" || hostname.endsWith(".tiktok.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Video covers & thumbnails", "Descriptions", "Comments"],
      limitationNote: "Encrypted HLS video streams and spoken audio are not decoded inside content scripts.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("tiktok", TIKTOK_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1500);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    querySelectorAllSafe(container, ["[data-e2e='video-desc']", "img[alt]", "a[title]"]).forEach(
      (el) => {
        add(el.innerText || el.textContent);
        add(el.getAttribute("alt") || el.getAttribute("title"));
      }
    );
    if (parts.size === 0) add(container.innerText || container.textContent);
    return Array.from(parts).join(" • ").slice(0, 1800);
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

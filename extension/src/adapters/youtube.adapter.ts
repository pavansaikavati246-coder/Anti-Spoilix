import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const YOUTUBE_DEFAULT_CONTAINERS = [
  "ytd-rich-item-renderer",
  "ytd-rich-grid-media",
  "yt-lockup-view-model",
  "ytd-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-playlist-video-renderer",
  "ytd-compact-video-renderer",
  "ytd-watch-next-secondary-results-renderer ytd-compact-video-renderer",
  "ytd-reel-item-renderer",
  "ytm-shorts-lockup-view-model",
  "ytm-shorts-lockup-view-model-v2",
  "ytd-reel-video-renderer",
  "#above-the-fold #title",
  "ytd-watch-metadata #description-inline-expander",
  "#description-inline-expander",
  "ytd-comment-thread-renderer",
  "ytd-comment-view-model",
];

/**
 * Comprehensive YouTube Adapter.
 * Uses only browser-rendered DOM elements and metadata (no undocumented APIs or scraping).
 */
export class YouTubeAdapter implements SiteAdapter {
  readonly name = "youtube";
  readonly platformKey = "youtube";

  matches(hostname: string): boolean {
    return hostname === "youtube.com" || hostname.endsWith(".youtube.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: [
        "Homepage thumbnails & previews",
        "Search results",
        "Shorts shelves & player",
        "Sidebar recommendations",
        "Watch title, description & comments",
      ],
      limitationNote:
        "Evaluates DOM titles, descriptions, comments, and accessible thumbnails only; cross-origin video frames are not decoded in-browser.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("youtube", YOUTUBE_DEFAULT_CONTAINERS);
    const raw = querySelectorAllSafe(root, selectors);
    return deduplicateContainers(raw, 1400);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };

    querySelectorAllSafe(container, [
      "#video-title",
      "#video-title-link",
      "h3 a",
      ".yt-lockup-metadata-view-model-wiz__title",
      "yt-shorts-video-title-view-model",
      "ytd-reel-player-header-renderer",
      "yt-formatted-string#content-text",
      "#content-text",
      "#attributed-snippet-text",
      "h1",
    ]).forEach((el) => {
      add(el.innerText || el.textContent);
      add(el.getAttribute("title"));
      add(el.getAttribute("aria-label"));
    });

    querySelectorAllSafe(container, ["ytd-thumbnail a", "img", "a#thumbnail"]).forEach((el) => {
      add(el.getAttribute("aria-label"));
      add(el.getAttribute("title"));
      add(el.getAttribute("alt"));
    });

    if (parts.size === 0) {
      add(container.getAttribute("aria-label"));
      add(container.innerText || container.textContent);
    }

    return Array.from(parts).join(" • ").slice(0, 1800);
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

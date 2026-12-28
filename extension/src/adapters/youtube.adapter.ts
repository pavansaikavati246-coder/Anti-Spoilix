import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

/**
 * Comprehensive YouTube Adapter.
 * Targets full video cards (thumbnail + title + metadata) on Home, Search,
 * Sidebar Recommendations, Shorts shelves/player, Watch title, Description, and Comments.
 */
export class YouTubeAdapter implements SiteAdapter {
  readonly name = "youtube";
  readonly platformKey = "youtube";

  matches(hostname: string): boolean {
    return hostname === "youtube.com" || hostname.endsWith(".youtube.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // Homepage & Subscriptions grid cards (includes ytd-thumbnail / yt-thumbnail-view-model + title)
      "ytd-rich-item-renderer",
      "ytd-rich-grid-media",
      // Modern YouTube Lockup component (Home, Sidebar & Recommendations)
      "yt-lockup-view-model",
      // Search results & playlists
      "ytd-video-renderer",
      "ytd-grid-video-renderer",
      "ytd-playlist-video-renderer",
      // Watch page sidebar recommendations
      "ytd-compact-video-renderer",
      // Shorts shelves, cards & Shorts feed player
      "ytd-reel-item-renderer",
      "ytm-shorts-lockup-view-model",
      "ytm-shorts-lockup-view-model-v2",
      "ytd-reel-video-renderer",
      // Watch page main title & expandable description
      "#above-the-fold #title",
      "ytd-watch-metadata #description-inline-expander",
      "#description-inline-expander",
      // Accessible comments
      "ytd-comment-thread-renderer",
      "ytd-comment-view-model",
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors));
    return deduplicateContainers(raw, 1400);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };

    // Prioritize video titles, channel badges, aria-labels, comment text, and description
    container
      .querySelectorAll<HTMLElement>(
        "#video-title, #video-title-link, h3 a, .yt-lockup-metadata-view-model-wiz__title, yt-formatted-string#content-text, #content-text, #attributed-snippet-text, h1"
      )
      .forEach((el) => {
        add(el.innerText || el.textContent);
        add(el.getAttribute("title"));
        add(el.getAttribute("aria-label"));
      });

    // Thumbnail alt / aria-label metadata
    container.querySelectorAll<HTMLElement>("ytd-thumbnail a, img, a#thumbnail").forEach((el) => {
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

import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

/**
 * Comprehensive Instagram Adapter.
 * Protects individual posts, carousels, videos, Reels cards/players, Explore tiles,
 * Stories dialogs, captions, and accessible comments without blurring the whole page.
 */
export class InstagramAdapter implements SiteAdapter {
  readonly name = "instagram";
  readonly platformKey = "instagram";

  matches(hostname: string): boolean {
    return hostname === "instagram.com" || hostname.endsWith(".instagram.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // Home feed & profile modal posts
      "main article",
      "div[role='dialog'] article",
      // Explore & Profile grid tiles (Reels, Posts, Carousels)
      "main a[href*='/reel/']",
      "main a[href*='/reels/']",
      "main a[href*='/p/']",
      // Reels feed individual reel containers (video + caption + overlay)
      "main section div[role='presentation']",
      // Stories modal preview where accessible
      "section[role='dialog'] > div",
      // Accessible comment items
      "ul ul li",
      "div[role='dialog'] ul li",
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors)).filter((el) => {
      // Never target huge root feed wrappers that would blur the whole Instagram page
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

    container
      .querySelectorAll<HTMLElement>(
        "h1, h2, span[dir='auto'], div[dir='auto'], figcaption, a[href*='/explore/tags/']"
      )
      .forEach((node) => add(node.innerText || node.textContent));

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

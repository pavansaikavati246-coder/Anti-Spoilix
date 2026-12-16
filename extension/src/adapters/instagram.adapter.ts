import type { SiteAdapter } from "./adapter-interface";

export class InstagramAdapter implements SiteAdapter {
  readonly name = "instagram";

  matches(hostname: string): boolean {
    return hostname === "instagram.com" || hostname.endsWith(".instagram.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // Feed posts & modal posts
      'main article',
      'div[role="dialog"] article',
      // Reels containers & descriptions
      'main div[role="presentation"]',
      // Explore tiles (Reels / Posts thumbnails + alt text)
      'main a[href*="/reel/"]',
      'main a[href*="/p/"]',
      // Stories overlay text / captions
      'section[role="dialog"] div[dir="auto"]',
      // Comment blocks & captions
      'ul ul li',
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors));
    // Deduplicate nested containers so child spans don't double-blur parent posts
    const unique: HTMLElement[] = [];
    for (const el of raw) {
      const parentMatched = unique.some((existing) => existing !== el && existing.contains(el));
      if (!parentMatched) {
        unique.push(el);
      }
    }
    return unique;
  }

  extractText(container: HTMLElement): string {
    const parts: string[] = [];
    const captions = container.querySelectorAll<HTMLElement>(
      'h1, h2, span[dir="auto"], div[dir="auto"], figcaption, a[href*="/explore/tags/"]'
    );
    captions.forEach((node) => {
      const text = (node.innerText || node.textContent || "").trim();
      if (text.length >= 2 && !parts.includes(text)) {
        parts.push(text);
      }
    });

    if (parts.length === 0) {
      const fallback = (container.innerText || container.textContent || "").trim();
      if (fallback) parts.push(fallback);
    }

    container.querySelectorAll<HTMLImageElement>("img[alt]").forEach((img) => {
      const alt = (img.getAttribute("alt") || "").trim();
      if (alt.length >= 6) parts.push(alt);
    });

    const aria = (container.getAttribute("aria-label") || "").trim();
    if (aria.length >= 6) parts.push(aria);

    return parts.join(" • ").replace(/\s+/g, " ").trim();
  }
}

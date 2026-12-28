import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class RedditAdapter implements SiteAdapter {
  readonly name = "reddit";
  readonly platformKey = "reddit";

  matches(hostname: string): boolean {
    return hostname === "reddit.com" || hostname.endsWith(".reddit.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // Modern Shreddit posts (captures title + thumbnail + image/video media slot + text)
      "shreddit-post",
      // Accessible Shreddit comments
      "shreddit-comment",
      // Classic & old.reddit posts and comments
      "div[data-testid='post-container']",
      "div.thing.link",
      "div[data-testid='comment']",
      "div.comment .entry",
    ].join(", ");

    return deduplicateContainers(Array.from(root.querySelectorAll<HTMLElement>(selectors)), 1600);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };

    add(container.getAttribute("post-title"));
    add(container.getAttribute("subreddit-prefixed-name"));

    container
      .querySelectorAll<HTMLElement>(
        "[slot='title'], [slot='text-body'], [slot='comment'], h3, a.title, p, img[alt]"
      )
      .forEach((el) => {
        add(el.innerText || el.textContent);
        add(el.getAttribute("alt"));
      });

    if (parts.size === 0) add(container.innerText || container.textContent);
    return Array.from(parts).join(" • ").slice(0, 1800);
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

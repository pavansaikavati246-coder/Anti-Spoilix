import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const REDDIT_DEFAULT_SELECTORS = [
  "shreddit-post",
  "shreddit-comment",
  "div[data-testid='post-container']",
  "div.thing.link",
  "div[data-testid='comment']",
  "div.comment .entry",
];

export class RedditAdapter implements SiteAdapter {
  readonly name = "reddit";
  readonly platformKey = "reddit";

  matches(hostname: string): boolean {
    return hostname === "reddit.com" || hostname.endsWith(".reddit.com");
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Feed posts", "Thumbnails & image previews", "Video previews", "Comments"],
      limitationNote: null,
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("reddit", REDDIT_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1600);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };

    add(container.getAttribute("post-title"));
    add(container.getAttribute("subreddit-prefixed-name"));

    querySelectorAllSafe(container, [
      "[slot='title']",
      "[slot='text-body']",
      "[slot='comment']",
      "[data-testid='post-rtjson-content']",
      "h3",
      "a.title",
      "p",
      "img[alt]",
    ]).forEach((el) => {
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

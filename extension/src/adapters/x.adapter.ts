import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const X_DEFAULT_SELECTORS = [
  "article[data-testid='tweet']",
  "div[data-testid='cellInnerDiv'] article",
];

export class XAdapter implements SiteAdapter {
  readonly name = "x";
  readonly platformKey = "x";

  matches(hostname: string): boolean {
    return (
      hostname === "x.com" ||
      hostname.endsWith(".x.com") ||
      hostname === "twitter.com" ||
      hostname.endsWith(".twitter.com")
    );
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Posts", "Images & GIFs", "Video previews", "Quoted cards"],
      limitationNote: null,
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("x", X_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1500);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    querySelectorAllSafe(container, [
      "[data-testid='tweetText']",
      "[data-testid='card.wrapper']",
      "[data-testid='tweetPhoto'] img[alt]",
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

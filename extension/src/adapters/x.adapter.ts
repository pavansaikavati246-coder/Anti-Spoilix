import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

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

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "article[data-testid='tweet']",
      "div[data-testid='cellInnerDiv'] article",
    ].join(", ");
    return deduplicateContainers(Array.from(root.querySelectorAll<HTMLElement>(selectors)), 1500);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    container
      .querySelectorAll<HTMLElement>("[data-testid='tweetText'], [data-testid='card.wrapper'], img[alt]")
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

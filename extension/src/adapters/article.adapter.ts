import {
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class ArticleAdapter implements SiteAdapter {
  readonly name = "article";
  readonly platformKey = "article";
  matches(hostname: string): boolean {
    return (
      hostname.includes("imdb.com") ||
      hostname.includes("fandom.com") ||
      hostname.includes("ign.com") ||
      hostname.includes("rottentomatoes.com")
    );
  }
  getTargetContainers(root: ParentNode): HTMLElement[] {
    return Array.from(
      root.querySelectorAll<HTMLElement>("article p, .review_body, .mw-parser-output > p")
    );
  }
  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").trim();
  }
  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

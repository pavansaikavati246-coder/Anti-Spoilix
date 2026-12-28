import {
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class GenericAdapter implements SiteAdapter {
  readonly name = "generic";
  readonly platformKey = "generic";
  matches(): boolean {
    return true;
  }
  getTargetContainers(root: ParentNode): HTMLElement[] {
    return Array.from(
      root.querySelectorAll<HTMLElement>(
        "article p, main p, [role='article'], .comment-body, .comment, .post-body, [data-spoilix-target]"
      )
    );
  }
  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").trim();
  }
  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

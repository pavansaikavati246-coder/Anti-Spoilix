import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class ThreadsAdapter implements SiteAdapter {
  readonly name = "threads";
  readonly platformKey = "threads";

  matches(hostname: string): boolean {
    return (
      hostname === "threads.net" ||
      hostname.endsWith(".threads.net") ||
      hostname === "threads.com" ||
      hostname.endsWith(".threads.com")
    );
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "div[data-pressable-container='true']",
      "main article",
    ].join(", ");
    return deduplicateContainers(Array.from(root.querySelectorAll<HTMLElement>(selectors)), 1400);
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

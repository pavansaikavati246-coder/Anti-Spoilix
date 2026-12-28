import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class SnapchatAdapter implements SiteAdapter {
  readonly name = "snapchat_web";
  readonly platformKey = "snapchat_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return hostname === "snapchat.com" || hostname.endsWith(".snapchat.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "[data-testid='chat-message']",
      "div[role='listitem']",
      "a[href*='/spotlight/']",
      "div[class*='StoryCard']",
    ].join(", ");
    return deduplicateContainers(Array.from(root.querySelectorAll<HTMLElement>(selectors)), 1200);
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class FacebookAdapter implements SiteAdapter {
  readonly name = "facebook";
  readonly platformKey = "facebook";

  matches(hostname: string): boolean {
    return hostname === "facebook.com" || hostname.endsWith(".facebook.com");
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "div[role='article']",
      "div[data-ad-preview='message']",
      "div[data-pagelet*='FeedUnit']",
      "a[href*='/reel/']",
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors)).filter(
      (el) => el.querySelectorAll("div[role='article']").length <= 1
    );
    return deduplicateContainers(raw, 1600);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    container
      .querySelectorAll<HTMLElement>("[data-ad-preview='message'], [dir='auto'], img[alt]")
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

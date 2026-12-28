import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class WhatsAppAdapter implements SiteAdapter {
  readonly name = "whatsapp_web";
  readonly platformKey = "whatsapp_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return hostname === "web.whatsapp.com";
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "[data-testid='msg-container']",
      "div.copyable-text",
      "div[role='row'] [data-testid='media-state-manager']",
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

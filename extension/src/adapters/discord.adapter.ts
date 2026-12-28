import {
  deduplicateContainers,
  extractStandardMedia,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

export class DiscordAdapter implements SiteAdapter {
  readonly name = "discord_web";
  readonly platformKey = "discord_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return (
      hostname === "discord.com" ||
      hostname === "ptb.discord.com" ||
      hostname === "canary.discord.com"
    );
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "li[id^='chat-messages-']",
      "div[id^='message-content-']",
      "article[class*='embed']",
    ].join(", ");
    return deduplicateContainers(Array.from(root.querySelectorAll<HTMLElement>(selectors)), 1400);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    container
      .querySelectorAll<HTMLElement>(
        "div[id^='message-content-'], [class*='embedTitle'], [class*='embedDescription'], img[alt]"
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

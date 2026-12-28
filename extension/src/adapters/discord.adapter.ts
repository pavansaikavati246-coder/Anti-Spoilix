import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const DISCORD_DEFAULT_SELECTORS = [
  "li[id^='chat-messages-']",
  "div[id^='message-content-']",
  "article[class*='embed']",
];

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

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Messages", "Embeds", "Image attachments", "Spoiler blocks"],
      limitationNote: "Private messages run through local-only privacy evaluation by default.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("discord_web", DISCORD_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1400);
  }

  extractText(container: HTMLElement): string {
    const parts = new Set<string>();
    const add = (val: string | null | undefined) => {
      const clean = (val || "").replace(/\s+/g, " ").trim();
      if (clean.length >= 2) parts.add(clean);
    };
    querySelectorAllSafe(container, [
      "div[id^='message-content-']",
      "[class*='embedTitle']",
      "[class*='embedDescription']",
      "[class*='spoilerContent']",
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

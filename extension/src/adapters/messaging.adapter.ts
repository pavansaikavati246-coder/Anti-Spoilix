import type { SiteAdapter } from "./adapter-interface";

const MESSAGING_DOMAINS = [
  "web.whatsapp.com",
  "web.snapchat.com",
  "snapchat.com",
  "discord.com",
  "ptb.discord.com",
  "canary.discord.com",
];

export function isPrivateMessagingHost(hostname: string): boolean {
  const clean = (hostname || "").toLowerCase();
  return MESSAGING_DOMAINS.some((d) => clean === d || clean.endsWith(`.${d}`));
}

export class MessagingAdapter implements SiteAdapter {
  readonly name = "messaging_web";
  readonly platformKey = "messaging_web";
  readonly requiresLocalPrivacyByDefault = true;

  matches(hostname: string): boolean {
    return isPrivateMessagingHost(hostname);
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // WhatsApp Web messages
      '[data-testid="msg-container"]',
      'div.copyable-text',
      // Discord Web messages & embeds
      'li[id^="chat-messages-"] div[id^="message-content-"]',
      'li[id^="chat-messages-"] article',
      // Snapchat Web message rows
      '[data-testid="chat-message"]',
      'div[role="listitem"]',
    ].join(", ");

    return Array.from(root.querySelectorAll<HTMLElement>(selectors));
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }
}

import type { SiteAdapter } from "./adapter-interface";

export class SocialAdapter implements SiteAdapter {
  readonly name = "social";

  matches(hostname: string): boolean {
    return (
      hostname.includes("x.com") ||
      hostname.includes("twitter.com") ||
      hostname.includes("threads.net") ||
      hostname.includes("threads.com") ||
      hostname.includes("facebook.com") ||
      hostname.includes("tiktok.com")
    );
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // X / Twitter tweets
      'article[data-testid="tweet"]',
      '[data-testid="tweetText"]',
      // Facebook feed posts & comments
      'div[role="article"]',
      'div[data-ad-preview="message"]',
      // TikTok video feed items, descriptions, captions, comments
      '[data-e2e="recommend-list-item-container"]',
      '[data-e2e="video-desc"]',
      '[data-e2e="comment-level-1"]',
      // Threads posts
      'div[data-pressable-container="true"]',
      'article',
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors));
    const unique: HTMLElement[] = [];
    for (const el of raw) {
      if (!unique.some((existing) => existing !== el && existing.contains(el))) {
        unique.push(el);
      }
    }
    return unique;
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }
}

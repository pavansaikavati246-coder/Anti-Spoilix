import type { SiteAdapter } from "./adapter-interface";

export class SocialAdapter implements SiteAdapter {
  readonly name = "social";
  matches(hostname: string): boolean {
    return (
      hostname.includes("x.com") ||
      hostname.includes("twitter.com") ||
      hostname.includes("threads.net")
    );
  }
  getTargetContainers(root: ParentNode): HTMLElement[] {
    return Array.from(
      root.querySelectorAll<HTMLElement>("article [data-testid='tweetText'], article div[lang]")
    );
  }
  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").trim();
  }
}

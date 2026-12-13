import type { SiteAdapter } from "./adapter-interface";

export class RedditAdapter implements SiteAdapter {
  readonly name = "reddit";
  matches(hostname: string): boolean {
    return hostname.includes("reddit.com");
  }
  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "shreddit-post [slot='title']",
      "shreddit-post [slot='text-body']",
      "shreddit-comment [slot='comment']",
      "div[data-testid='post-container'] h3",
      "div[data-testid='comment'] p",
    ].join(", ");
    return Array.from(root.querySelectorAll<HTMLElement>(selectors));
  }
  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").trim();
  }
}

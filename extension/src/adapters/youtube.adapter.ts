import type { SiteAdapter } from "./adapter-interface";

export class YouTubeAdapter implements SiteAdapter {
  readonly name = "youtube";
  matches(hostname: string): boolean {
    return hostname.includes("youtube.com");
  }
  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      "ytd-comment-renderer #content-text",
      "ytd-video-renderer #video-title",
      "ytd-rich-item-renderer #video-title",
      "#description-inline-expander",
    ].join(", ");
    return Array.from(root.querySelectorAll<HTMLElement>(selectors));
  }
  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").trim();
  }
}

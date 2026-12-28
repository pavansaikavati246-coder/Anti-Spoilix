import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const THREADS_DEFAULT_SELECTORS = ["div[data-pressable-container='true']", "main article"];

export class ThreadsAdapter implements SiteAdapter {
  readonly name = "threads";
  readonly platformKey = "threads";

  matches(hostname: string): boolean {
    return (
      hostname === "threads.net" ||
      hostname.endsWith(".threads.net") ||
      hostname === "threads.com" ||
      hostname.endsWith(".threads.com")
    );
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: ["Posts", "Images", "Video cards", "Captions"],
      limitationNote: null,
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = getEffectiveSelectors("threads", THREADS_DEFAULT_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1400);
  }

  extractText(container: HTMLElement): string {
    return (container.innerText || container.textContent || "").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

import type { SiteAdapter } from "../adapters/adapter-interface";
import { computeFingerprint } from "../utils/hash";
import { extractVisualMediaCues } from "./vision-extractor";

export interface ExtractedBatchItem {
  element_id: string;
  fingerprint: string;
  text: string;
  element: HTMLElement;
}

export class ElementDetector {
  private readonly processed = new WeakSet<HTMLElement>();
  private readonly byId = new Map<string, HTMLElement>();
  private counter = 0;

  isTracked(el: HTMLElement): boolean {
    return this.processed.has(el) || el.dataset.spoilixTracked === "1";
  }

  register(el: HTMLElement): string {
    this.processed.add(el);
    el.dataset.spoilixTracked = "1";
    const id = `spoilix_el_${++this.counter}`;
    this.byId.set(id, el);
    return id;
  }

  getElement(id: string): HTMLElement | undefined {
    return this.byId.get(id);
  }

  clear(): void {
    this.byId.clear();
  }

  extractUnseenItems(
    root: ParentNode,
    adapter: SiteAdapter,
    minLength = 18
  ): ExtractedBatchItem[] {
    const containers = adapter.getTargetContainers(root);
    const results: ExtractedBatchItem[] = [];

    for (const el of containers) {
      if (this.isTracked(el)) continue;
      if (el.closest(".anti-spoilix-overlay-host")) continue;
      const rawText = adapter.extractText(el).trim();
      const visualText = extractVisualMediaCues(el).trim();
      const combined = visualText && !rawText.includes(visualText.slice(0, 24))
        ? `${rawText} ${visualText}`.trim()
        : rawText || visualText;
      const effectiveMin = adapter.name === "movie_portal" ? 3 : Math.min(minLength, 12);
      if (combined.length < effectiveMin) continue;

      const clipped = combined.slice(0, 2200);
      const id = this.register(el);
      results.push({
        element_id: id,
        fingerprint: computeFingerprint(clipped),
        text: clipped,
        element: el,
      });
    }

    return results;
  }
}

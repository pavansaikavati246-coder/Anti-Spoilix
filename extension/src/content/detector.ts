import type { SiteAdapter } from "../adapters/adapter-interface";
import { computeFingerprint } from "../utils/hash";
import { analyzeContainerVisuals } from "./vision-analyzer";

export interface ExtractedBatchItem {
  element_id: string;
  fingerprint: string;
  text: string;
  element: HTMLElement;
}

export class ElementDetector {
  private processed = new WeakSet<HTMLElement>();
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
    const el = this.byId.get(id);
    if (el && !el.isConnected) {
      this.byId.delete(id);
      return undefined;
    }
    return el;
  }

  pruneDisconnected(): void {
    for (const [id, el] of this.byId.entries()) {
      if (!el.isConnected) {
        this.byId.delete(id);
      }
    }
  }

  clear(): void {
    this.byId.clear();
    this.processed = new WeakSet<HTMLElement>();
  }

  extractUnseenItems(
    root: ParentNode,
    adapter: SiteAdapter,
    minLength = 18
  ): { items: ExtractedBatchItem[]; totalContainersFound: number } {
    this.pruneDisconnected();
    const containers = adapter.getTargetContainers(root);
    const results: ExtractedBatchItem[] = [];

    for (const el of containers) {
      if (!el.isConnected) continue;
      if (this.isTracked(el)) continue;
      if (el.closest(".anti-spoilix-overlay-host")) continue;
      const rawText = adapter.extractText(el).trim();
      const visualMeta = analyzeContainerVisuals(el);
      const visualText = visualMeta.combinedVisualText.trim();
      const combined =
        visualText && !rawText.includes(visualText.slice(0, 24))
          ? `${rawText} ${visualText}`.trim()
          : rawText || visualText;
      const effectiveMin = adapter.name === "movie_portal" ? 3 : Math.min(minLength, 10);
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

    return { items: results, totalContainersFound: containers.length };
  }
}

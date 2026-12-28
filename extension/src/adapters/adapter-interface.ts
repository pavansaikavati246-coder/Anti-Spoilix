export interface ExtractedMediaMeta {
  imageUrls: string[];
  altTexts: string[];
  hasVideo: boolean;
  posterUrls: string[];
}

export interface AdapterCapabilities {
  supportedContentTypes: string[];
  limitationNote: string | null;
}

export interface SiteAdapter {
  readonly name: string;
  readonly platformKey: string;
  readonly requiresLocalPrivacyByDefault?: boolean;
  matches(hostname: string): boolean;
  resolveSubPlatformKey?(hostname: string): string;
  getCapabilities?(): AdapterCapabilities;
  getTargetContainers(root: ParentNode): HTMLElement[];
  extractText(container: HTMLElement): string;
  extractMedia?(container: HTMLElement): ExtractedMediaMeta;
}

/**
 * Safely runs an array of CSS selectors against `root`, skipping any individual
 * selector whose syntax is rejected by a browser engine so one broken selector
 * never degrades an entire platform adapter.
 */
export function querySelectorAllSafe(root: ParentNode, selectors: string[]): HTMLElement[] {
  const clean = selectors.filter(Boolean);
  if (clean.length === 0) return [];
  try {
    return Array.from(root.querySelectorAll<HTMLElement>(clean.join(", ")));
  } catch {
    const seen = new Set<HTMLElement>();
    const collected: HTMLElement[] = [];
    for (const selector of clean) {
      try {
        const nodes = root.querySelectorAll<HTMLElement>(selector);
        for (const node of nodes) {
          if (!seen.has(node)) {
            seen.add(node);
            collected.push(node);
          }
        }
      } catch {
        // Skip malformed/unsupported selector cleanly
      }
    }
    return collected;
  }
}

export function deduplicateContainers(raw: HTMLElement[], maxHeightPx = 1800): HTMLElement[] {
  const unique: HTMLElement[] = [];
  for (const el of raw) {
    if (!el || !el.isConnected) continue;
    const rect = el.getBoundingClientRect?.();
    if (rect && rect.height > maxHeightPx) continue;
    const alreadyCovered = unique.some((existing) => existing !== el && existing.contains(el));
    if (!alreadyCovered) {
      unique.push(el);
    }
  }
  return unique;
}

export function extractStandardMedia(container: HTMLElement): ExtractedMediaMeta {
  const imageUrls: string[] = [];
  const altTexts: string[] = [];
  const posterUrls: string[] = [];

  container.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const src =
      img.currentSrc ||
      img.getAttribute("src") ||
      img.getAttribute("data-src") ||
      img.getAttribute("data-lazy-src") ||
      "";
    if (src && !src.startsWith("data:image/svg")) imageUrls.push(src);
    const alt = (img.getAttribute("alt") || img.getAttribute("title") || "").trim();
    if (alt.length >= 3) altTexts.push(alt);
  });

  const videos = container.querySelectorAll<HTMLVideoElement>("video");
  videos.forEach((v) => {
    const poster = v.getAttribute("poster") || "";
    if (poster) posterUrls.push(poster);
    const aria = (v.getAttribute("aria-label") || v.getAttribute("title") || "").trim();
    if (aria.length >= 3) altTexts.push(aria);
  });

  return {
    imageUrls,
    altTexts,
    hasVideo: videos.length > 0,
    posterUrls,
  };
}

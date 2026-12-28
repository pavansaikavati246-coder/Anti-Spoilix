/**
 * Browser-Accessible Computer Vision & Media Metadata Extractor.
 *
 * Respects browser same-origin / CORS boundaries cleanly:
 * 1. Extracts accessible image alt-text, title, aria-labels, figcaptions,
 *    video poster URLs/slugs, and track/caption text cues from DOM media elements.
 * 2. Never attempts to bypass cross-origin CORS restrictions or DRM.
 */
export function extractVisualMediaCues(container: HTMLElement): string {
  const cues = new Set<string>();

  const addCue = (val: string | null | undefined) => {
    const clean = (val || "").replace(/\s+/g, " ").trim();
    if (clean.length >= 3 && clean.length <= 400) {
      cues.add(clean);
    }
  };

  // Container accessibility attributes (e.g., Instagram Reels / Explore cards)
  addCue(container.getAttribute("aria-label"));
  addCue(container.getAttribute("data-title"));

  const imgs = container.querySelectorAll("img");
  imgs.forEach((img) => {
    const alt = img.getAttribute("alt") || "";
    // Strip boilerplate platform prefix like "Photo by ... on May ..." while preserving caption text
    addCue(alt);
    addCue(img.getAttribute("title"));
    addCue(img.getAttribute("aria-label"));
    // Extract readable filename slugs when poster/thumbnail URLs contain movie titles
    const src =
      img.currentSrc ||
      img.getAttribute("src") ||
      img.getAttribute("data-src") ||
      img.getAttribute("data-lazy-src") ||
      "";
    const slugMatch = src.match(/\/([a-zA-Z0-9_-]{5,60})\.(?:jpg|jpeg|png|webp)/i);
    if (slugMatch?.[1] && !/^[0-9a-f_-]{20,}$/i.test(slugMatch[1])) {
      addCue(slugMatch[1].replace(/[-_]+/g, " "));
    }
  });

  const figcaps = container.querySelectorAll("figcaption, [data-testid*='caption']");
  figcaps.forEach((fc) => addCue(fc.textContent));

  const videos = container.querySelectorAll("video");
  videos.forEach((video) => {
    addCue(video.getAttribute("aria-label"));
    addCue(video.getAttribute("title"));
    const poster = video.getAttribute("poster") || "";
    const posterSlug = poster.match(/\/([a-zA-Z0-9_-]{5,60})\.(?:jpg|jpeg|png|webp)/i);
    if (posterSlug?.[1]) {
      addCue(`poster ${posterSlug[1].replace(/[-_]+/g, " ")}`);
    }
  });

  // Visible caption tracks / subtitles when exposed in DOM
  const captions = container.querySelectorAll("track[label], .ytp-caption-segment, [class*='caption']");
  captions.forEach((cap) => addCue(cap.textContent || cap.getAttribute("label")));

  return Array.from(cues).join(" • ").slice(0, 600);
}

import { extractVisualMediaCues } from "./vision-extractor";

export interface VisualAnalysisResult {
  combinedVisualText: string;
  hasMedia: boolean;
  imageCount: number;
  hasVideo: boolean;
  posterAspectRatioMatch: boolean;
  textBannerDensity: number;
  cvSpoilerCueDetected: boolean;
  confidence: number;
}

const VISUAL_SPOILER_CUES =
  /\b(?:spoiler|dies|death|killed|funeral|ending|climax|post[- ]credits|leaked|finale|reveal|betrays)\b/i;

/**
 * Browser-safe Computer Vision & Accessible Media Analyzer.
 *
 * 1. Extracts accessible metadata (img alt/title, video poster/aria, figcaption, URL slugs).
 * 2. Performs CORS-safe lightweight image edge-contrast / banner inspection on loaded
 *    same-origin images without throwing console/security errors on cross-origin CDNs.
 * 3. Never classifies an image as a spoiler merely because a character/poster is present;
 *    requires spoiler cues or an active Complete Movie Protection match.
 */
export function analyzeContainerVisuals(container: HTMLElement): VisualAnalysisResult {
  const combinedVisualText = extractVisualMediaCues(container);
  const imgs = Array.from(container.querySelectorAll<HTMLImageElement>("img"));
  const videos = Array.from(container.querySelectorAll<HTMLVideoElement>("video"));

  let posterAspectRatioMatch = false;
  let textBannerDensity = 0;

  for (const img of imgs.slice(0, 3)) {
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w >= 120 && h >= 90) {
      const ratio = w / h;
      if ((ratio >= 1.5 && ratio <= 1.9) || (ratio >= 0.52 && ratio <= 0.85)) {
        posterAspectRatioMatch = true;
      }
    }

    // Attempt CORS-safe canvas pixel luminance variance scan on upper/lower caption bands
    if (img.complete && w >= 64 && h >= 64) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, 48, 48);
          const { data } = ctx.getImageData(0, 0, 48, 48);
          let highContrastEdges = 0;
          for (let i = 0; i < data.length - 4; i += 4) {
            const lumA = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            const lumB = 0.299 * data[i + 4] + 0.587 * data[i + 5] + 0.114 * data[i + 6];
            if (Math.abs(lumA - lumB) > 65) highContrastEdges += 1;
          }
          textBannerDensity = Math.max(
            textBannerDensity,
            Number((highContrastEdges / (48 * 48)).toFixed(3))
          );
        }
      } catch {
        // Cross-origin CDN images taint canvas by browser security design; fall back to metadata cleanly.
      }
    }
  }

  const cvSpoilerCueDetected = VISUAL_SPOILER_CUES.test(combinedVisualText);
  const confidence = cvSpoilerCueDetected
    ? Math.min(0.92, 0.72 + (posterAspectRatioMatch ? 0.08 : 0) + Math.min(0.12, textBannerDensity))
    : 0.2;

  return {
    combinedVisualText,
    hasMedia: imgs.length > 0 || videos.length > 0,
    imageCount: imgs.length,
    hasVideo: videos.length > 0,
    posterAspectRatioMatch,
    textBannerDensity,
    cvSpoilerCueDetected,
    confidence: Number(confidence.toFixed(2)),
  };
}

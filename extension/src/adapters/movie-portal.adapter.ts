import { getEffectiveSelectors } from "../services/platform-config.service";
import {
  deduplicateContainers,
  extractStandardMedia,
  querySelectorAllSafe,
  type AdapterCapabilities,
  type ExtractedMediaMeta,
  type SiteAdapter,
} from "./adapter-interface";

const MOVIE_PORTAL_ONLY_HINTS = [
  "movierulz",
  "ibomma",
  "indian4movies",
  "movieblast",
  "wikipedia.org",
  "letterboxd.com",
  "myanimelist.net",
  "anilist.co",
  "crunchyroll.com",
  "netflix.com",
  "primevideo.com",
  "hotstar.com",
  "jiocinema.com",
  "aha.video",
  "zee5.com",
  "sonyliv.com",
];

const ALL_MOVIE_PORTAL_CONTEXT_HINTS = [
  ...MOVIE_PORTAL_ONLY_HINTS,
  "imdb.com",
  "rottentomatoes.com",
  "fandom.com",
  "ign.com",
];

const DEFAULT_MOVIE_PORTAL_SELECTORS = [
  ".cont_display",
  ".boxed",
  ".article-item",
  ".movie-card",
  ".film-card",
  "[class*='movie-item']",
  "[class*='poster-card']",
  "figure",
  "article",
  "#firstHeading",
  "table.infobox",
  ".mw-parser-output > p",
  ".mw-parser-output > ul > li",
  ".mw-parser-output > h2",
  ".mw-parser-output > h3",
  ".review_body",
  "[data-spoilix-target]",
  "main li",
  "main p",
];

export function isMovieOrWikiPortalHost(hostname: string): boolean {
  const clean = (hostname || "").toLowerCase();
  return ALL_MOVIE_PORTAL_CONTEXT_HINTS.some((h) => clean.includes(h));
}

export class MoviePortalAdapter implements SiteAdapter {
  readonly name = "movie_portal";
  readonly platformKey = "movie_portal";

  matches(hostname: string): boolean {
    const clean = (hostname || "").toLowerCase();
    return MOVIE_PORTAL_ONLY_HINTS.some((h) => clean.includes(h));
  }

  resolveSubPlatformKey(hostname: string): string {
    const clean = (hostname || "").toLowerCase();
    if (clean.includes("ibomma")) return "ibomma";
    if (clean.includes("indian4movies")) return "indian4movies";
    if (clean.includes("movieblast")) return "movieblast";
    if (clean.includes("movierulz")) return "movierulz";
    if (clean.includes("wikipedia.org")) return "wikipedia";
    return "movie_portal";
  }

  getCapabilities(): AdapterCapabilities {
    return {
      supportedContentTypes: [
        "Title listings & posters",
        "Plot sections & infoboxes",
        "Reviews & episode lists",
      ],
      limitationNote:
        "Legitimate browser-side DOM filtering only; never scrapes, downloads, or bypasses portal controls.",
    };
  }

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const subKey =
      typeof window !== "undefined" ? this.resolveSubPlatformKey(window.location.hostname) : "wikipedia";
    const selectors = getEffectiveSelectors(subKey, DEFAULT_MOVIE_PORTAL_SELECTORS);
    return deduplicateContainers(querySelectorAllSafe(root, selectors), 1600);
  }

  extractText(container: HTMLElement): string {
    const parts: string[] = [];
    const base = (container.innerText || container.textContent || "").trim();
    if (base) parts.push(base);

    container.querySelectorAll<HTMLElement>("a[title], img[alt], img[title]").forEach((el) => {
      const t = el.getAttribute("title") || el.getAttribute("alt") || "";
      const clean = t.trim();
      if (clean.length >= 3 && !base.toLowerCase().includes(clean.toLowerCase())) {
        parts.push(clean);
      }
    });

    return parts.join(" • ").replace(/\s+/g, " ").trim();
  }

  extractMedia(container: HTMLElement): ExtractedMediaMeta {
    return extractStandardMedia(container);
  }
}

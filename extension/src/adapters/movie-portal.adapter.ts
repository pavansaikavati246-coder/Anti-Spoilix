import type { SiteAdapter } from "./adapter-interface";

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

  getTargetContainers(root: ParentNode): HTMLElement[] {
    const selectors = [
      // Common movie directory cards (MovieRulz, iBomma, Indian4Movies, OTT tiles)
      ".cont_display",
      ".boxed",
      ".article-item",
      ".movie-card",
      ".film-card",
      "[class*='movie-item']",
      "[class*='poster-card']",
      "figure",
      "article",
      // Wikipedia / Wiki plot, infobox, headings & list items
      "#firstHeading",
      "table.infobox",
      ".mw-parser-output > p",
      ".mw-parser-output > ul > li",
      ".mw-parser-output > h2",
      ".mw-parser-output > h3",
      // Fallback movie links / list cards
      ".review_body",
      "[data-spoilix-target]",
      "main li",
      "main p",
    ].join(", ");

    const raw = Array.from(root.querySelectorAll<HTMLElement>(selectors));
    const unique: HTMLElement[] = [];
    for (const el of raw) {
      if (!unique.some((existing) => existing !== el && existing.contains(el))) {
        unique.push(el);
      }
    }
    return unique;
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
}

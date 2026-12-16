import type {
  GlobalMovieRecord,
  MovieIdentificationMatch,
  UserMovieRecord,
} from "@anti-spoilix/shared";

const MOVIE_CONTEXT_CUES = [
  "movie",
  "film",
  "cinema",
  "teaser",
  "trailer",
  "poster",
  "review",
  "box office",
  "director",
  "actor",
  "actress",
  "cast",
  "release",
  "climax",
  "ending",
  "twist",
  "post credit",
  "post-credits",
  "cameo",
  "spoiler",
  "ott",
  "theatre",
  "theater",
  "first look",
  "glimpse",
  "song",
  "bgm",
  "ost",
  "soundtrack",
  "season",
  "episode",
  "series",
  "anime",
  "chapter",
  "promo",
  "announcement",
  "character",
  "hero",
  "villain",
  "sequel",
  "prequel",
  "part 2",
  "re-release",
  "blockbuster",
];

export function normalizeForMatch(text: string): string {
  const decomposed = (text || "").normalize("NFKD");
  const stripped = decomposed.replace(/[\u0300-\u036f]/g, "");
  return stripped
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function foldTransliteration(text: string): string {
  return normalizeForMatch(text)
    .replace(/(.)\1+/g, "$1")
    .replace(/ph/g, "f")
    .replace(/bh/g, "b")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/sh/g, "s")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u");
}

export function hasMovieContextCue(rawText: string, normalizedText?: string): boolean {
  if ((rawText || "").includes("#")) return true;
  const norm = normalizedText ?? normalizeForMatch(rawText);
  return MOVIE_CONTEXT_CUES.some((cue) => norm.includes(cue));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAscii(value: string): boolean {
  return /^[\x00-\x7f]*$/.test(value);
}

function matchTermInText(
  term: string,
  normText: string,
  foldedText: string,
  rawText: string,
  forceMovieContext = false
): boolean {
  const normTerm = normalizeForMatch(term);
  if (!normTerm) return false;

  const ascii = isAscii(normTerm);
  const shortSingle = normTerm.length <= 4 && !normTerm.includes(" ");

  let exactHit = false;
  if (ascii) {
    const regex = new RegExp(`(?<![a-z0-9])${escapeRegex(normTerm)}(?![a-z0-9])`, "i");
    exactHit = regex.test(normText);
  } else {
    exactHit = normText.includes(normTerm);
  }

  if (exactHit) {
    if (shortSingle && !forceMovieContext) {
      return hasMovieContextCue(rawText, normText);
    }
    return true;
  }

  const foldedTerm = foldTransliteration(term);
  if (foldedTerm.length >= 5 && ascii) {
    const foldedRegex = new RegExp(`(?<![a-z0-9])${escapeRegex(foldedTerm)}(?![a-z0-9])`, "i");
    if (foldedRegex.test(foldedText)) {
      return true;
    }
  }

  return false;
}

interface CandidateHit {
  term: string;
  matchType: MovieIdentificationMatch["matchType"];
  confidence: number;
}

function scanMovieRecord(
  movie: Partial<GlobalMovieRecord> & { title: string },
  normText: string,
  foldedText: string,
  rawText: string,
  forceMovieContext = false
): CandidateHit | null {
  const candidates: Array<{ term: string; matchType: MovieIdentificationMatch["matchType"]; confidence: number }> = [];

  if (movie.title?.trim()) {
    candidates.push({ term: movie.title.trim(), matchType: "title", confidence: 0.96 });
  }
  if (movie.original_title?.trim()) {
    candidates.push({ term: movie.original_title.trim(), matchType: "original_title", confidence: 0.95 });
  }

  const groups: Array<[string[] | undefined, MovieIdentificationMatch["matchType"], number]> = [
    [movie.alternative_titles, "alternative_title", 0.92],
    [movie.regional_titles, "regional_title", 0.94],
    [movie.transliterated_titles, "transliteration", 0.90],
    [movie.spelling_variations, "spelling_variation", 0.89],
    [movie.movie_aliases, "alias", 0.88],
    [movie.character_names, "character_name", 0.84],
  ];

  for (const [list, matchType, confidence] of groups) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const term = String(entry || "").trim();
      if (term) candidates.push({ term, matchType, confidence });
    }
  }

  for (const candidate of candidates) {
    if (matchTermInText(candidate.term, normText, foldedText, rawText, forceMovieContext)) {
      if (
        candidate.matchType === "character_name" &&
        normalizeForMatch(candidate.term).length < 6 &&
        !forceMovieContext &&
        !hasMovieContextCue(rawText, normText)
      ) {
        continue;
      }
      return {
        term: candidate.term,
        matchType: candidate.matchType,
        confidence: candidate.confidence,
      };
    }
  }
  return null;
}

export function identifyMovieInText(
  rawText: string,
  globalMovies: GlobalMovieRecord[],
  personalMovies: UserMovieRecord[],
  forceMovieContext = false
): MovieIdentificationMatch {
  const normText = normalizeForMatch(rawText);
  const foldedText = foldTransliteration(rawText);

  if (!normText) {
    return {
      matched: false,
      movieId: null,
      movieTitle: null,
      matchedTerm: null,
      matchType: "none",
      source: "none",
      confidence: 0,
      globalMovie: null,
      personalMovie: null,
    };
  }

  let matchedGlobal: GlobalMovieRecord | null = null;
  let globalHit: CandidateHit | null = null;
  for (const gm of globalMovies) {
    if (gm.is_archived || !gm.is_active) continue;
    const hit = scanMovieRecord(gm, normText, foldedText, rawText, forceMovieContext);
    if (hit) {
      matchedGlobal = gm;
      globalHit = hit;
      break;
    }
  }

  let matchedPersonal: UserMovieRecord | null = null;
  let personalHit: CandidateHit | null = null;
  for (const pm of personalMovies) {
    if (!pm.is_active) continue;
    const hit = scanMovieRecord(pm, normText, foldedText, rawText, forceMovieContext);
    if (hit) {
      matchedPersonal = pm;
      personalHit = hit;
      break;
    }
  }

  if (!matchedGlobal && !matchedPersonal) {
    return {
      matched: false,
      movieId: null,
      movieTitle: null,
      matchedTerm: null,
      matchType: "none",
      source: "none",
      confidence: 0,
      globalMovie: null,
      personalMovie: null,
    };
  }

  const bestHit = globalHit ?? personalHit!;
  const bestMovie = matchedGlobal ?? matchedPersonal!;
  const source: MovieIdentificationMatch["source"] =
    matchedGlobal && matchedPersonal ? "both" : matchedGlobal ? "global" : "personal";

  return {
    matched: true,
    movieId: bestMovie.id,
    movieTitle: bestMovie.title,
    matchedTerm: bestHit.term,
    matchType: bestHit.matchType,
    source,
    confidence: bestHit.confidence,
    globalMovie: matchedGlobal,
    personalMovie: matchedPersonal,
  };
}

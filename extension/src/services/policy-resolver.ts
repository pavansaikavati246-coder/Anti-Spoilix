import type {
  EffectivePolicyResult,
  FourTierSeverity,
  GlobalPlatformSetting,
  MovieProtectionMode,
  TwoWayPolicyBundle,
} from "@anti-spoilix/shared";
import { isMovieOrWikiPortalHost } from "../adapters/movie-portal.adapter";
import { hasMovieContextCue, identifyMovieInText, normalizeForMatch } from "./movie-identifier";

export function mapFourTierSeverity(mlSeverity: string, confidence: number): FourTierSeverity {
  if (mlSeverity === "non_spoiler" || confidence < 0.35) {
    return "no_spoiler";
  }
  if (mlSeverity === "major_spoiler") {
    return confidence >= 0.85 ? "critical_spoiler" : "heavy_spoiler";
  }
  return confidence >= 0.78 ? "heavy_spoiler" : "mild_spoiler";
}

export function isRelevantMovieContent(text: string, portalContext = false): boolean {
  if (portalContext) return true;
  if (hasMovieContextCue(text)) return true;
  const norm = normalizeForMatch(text);
  return norm.includes("http") || norm.split(" ").filter(Boolean).length >= 3;
}

export interface PageContextHints {
  pageTitle?: string;
  pageUrl?: string;
}

export function resolvePlatformKey(
  domain: string,
  globalPlatforms: GlobalPlatformSetting[]
): string {
  const clean = (domain || "").toLowerCase().replace(/^www\./, "");
  for (const gp of globalPlatforms) {
    for (const d of gp.domains || []) {
      const dClean = String(d).toLowerCase().replace(/^www\./, "");
      if (clean === dClean || clean.endsWith(`.${dClean}`)) {
        return gp.platform_key;
      }
    }
  }
  return clean || "web";
}

export interface MlPredictionInput {
  severity: string;
  confidence: number;
  category?: string;
}

export function resolveTwoWayPolicy(
  text: string,
  domain: string,
  mlPrediction: MlPredictionInput,
  bundle: TwoWayPolicyBundle,
  pageHints?: PageContextHints
): EffectivePolicyResult {
  const gs = bundle.globalSettings;
  const globalVersion = Number(gs.global_version || 1);
  const fourTier = mapFourTierSeverity(mlPrediction.severity, mlPrediction.confidence);

  // 1. Global platform availability (cannot be overridden personally)
  const platformKey = resolvePlatformKey(domain, bundle.globalPlatforms);
  const gp = bundle.globalPlatforms.find((p) => p.platform_key === platformKey);
  const globalPlatformEnabled = gp ? gp.is_globally_enabled : true;
  const globalPlatformMandatory = gp ? gp.is_mandatory : false;

  const pp = bundle.personalPlatformPrefs.find((p) => p.platform_key === platformKey);
  const personalPlatformEnabled = !globalPlatformEnabled ? false : (pp ? pp.is_enabled : true);

  if (!globalPlatformEnabled) {
    return {
      platform: platformKey,
      global_platform_enabled: false,
      personal_platform_enabled: false,
      website_blocked: false,
      movie_id: null,
      movie_title: null,
      global_movie_protected: false,
      personal_movie_protected: false,
      protection_mode: gs.default_protection_mode,
      severity: "no_spoiler",
      effective_protection: false,
      policy_source: "disabled_platform",
      action: "allow",
      mandatory_locked: true,
      global_version: globalVersion,
      reason: "platform_globally_disabled",
    };
  }

  // 2. Website-Level Protection / Blocking Rules
  const cleanDomain = (domain || "").toLowerCase().replace(/^www\./, "");
  const gw = bundle.globalWebsites.find(
    (w) =>
      w.is_active &&
      !w.is_archived &&
      cleanDomain.includes(w.domain.toLowerCase().replace(/^www\./, ""))
  );
  const pw = bundle.personalWebsitePrefs.find((w) =>
    cleanDomain.includes(w.domain.toLowerCase().replace(/^www\./, ""))
  );

  let websiteBlocked = false;
  if (gw && (gw.protection_scope === "website_block" || gw.protection_scope === "both")) {
    if ((gs.mandatory_block_configured_sites || gw.is_mandatory) && gw.default_blocking_enabled) {
      websiteBlocked = true;
    } else if (pw) {
      websiteBlocked = Boolean(pw.website_level_block || pw.mode === "block");
    } else {
      websiteBlocked = Boolean(gw.default_blocking_enabled);
    }
  } else if (pw && (pw.website_level_block || pw.mode === "block")) {
    websiteBlocked = true;
  }

  if (websiteBlocked) {
    const locked = Boolean(gw && (gw.is_mandatory || gs.mandatory_block_configured_sites));
    return {
      platform: platformKey,
      global_platform_enabled: true,
      personal_platform_enabled: personalPlatformEnabled,
      website_blocked: true,
      movie_id: null,
      movie_title: null,
      global_movie_protected: false,
      personal_movie_protected: false,
      protection_mode: gs.default_protection_mode,
      severity: "critical_spoiler",
      effective_protection: true,
      policy_source: locked ? "mandatory_global" : "website_block",
      action: "block_site",
      mandatory_locked: locked,
      global_version: globalVersion,
      reason: "configured_website_level_block",
    };
  }

  // 3. Movie Identification across Global + Personal Movie Blacklists
  // Treat movie directories (MovieRulz, iBomma, Indian4Movies, Wikipedia, IMDb, OTTs) as movie context
  const isPortal = Boolean(gw) || isMovieOrWikiPortalHost(domain);
  let movieMatch = identifyMovieInText(text, bundle.globalMovies, bundle.personalMovies, isPortal);
  // If user is inside a dedicated movie page (e.g. Wikipedia / MovieRulz article for a protected title),
  // match paragraph blocks against pageTitle / pageUrl too!
  if (!movieMatch.matched && isPortal && (pageHints?.pageTitle || pageHints?.pageUrl)) {
    const pageDescriptor = `${pageHints.pageTitle ?? ""} ${pageHints.pageUrl ?? ""}`.trim();
    const pageMatch = identifyMovieInText(pageDescriptor, bundle.globalMovies, bundle.personalMovies, true);
    if (pageMatch.matched) {
      movieMatch = pageMatch;
    }
  }
  const gm = movieMatch.globalMovie;
  const pm = movieMatch.personalMovie;
  const globalMovieProtected = Boolean(gm);
  const personalMovieProtected = Boolean(pm);

  const mandatoryLocked = Boolean(
    (gm && (gm.is_mandatory || gs.mandatory_enforce_global_movies)) ||
      gs.mandatory_enforce_complete_mode ||
      globalPlatformMandatory
  );

  let effectiveMode: MovieProtectionMode = bundle.personalDefaultMode || gs.default_protection_mode;
  if (gs.mandatory_enforce_complete_mode) {
    effectiveMode = "complete_movie_protection";
  } else if (gm && (gm.is_mandatory || !pm)) {
    effectiveMode = gm.protection_mode;
  } else if (pm) {
    effectiveMode = pm.protection_mode;
  }

  // Respect personal disable switches ONLY when not locked by a mandatory global policy
  if (!personalPlatformEnabled && !(mandatoryLocked && globalMovieProtected)) {
    return {
      platform: platformKey,
      global_platform_enabled: true,
      personal_platform_enabled: false,
      website_blocked: false,
      movie_id: movieMatch.movieId,
      movie_title: movieMatch.movieTitle,
      global_movie_protected: globalMovieProtected,
      personal_movie_protected: personalMovieProtected,
      protection_mode: effectiveMode,
      severity: fourTier,
      effective_protection: false,
      policy_source: "personal",
      action: "allow",
      mandatory_locked: false,
      global_version: globalVersion,
      reason: "personal_platform_disabled",
    };
  }

  if ((!bundle.personalProtectionEnabled || !gs.global_spoiler_detection) && !(mandatoryLocked && globalMovieProtected)) {
    return {
      platform: platformKey,
      global_platform_enabled: true,
      personal_platform_enabled: personalPlatformEnabled,
      website_blocked: false,
      movie_id: movieMatch.movieId,
      movie_title: movieMatch.movieTitle,
      global_movie_protected: globalMovieProtected,
      personal_movie_protected: personalMovieProtected,
      protection_mode: effectiveMode,
      severity: fourTier,
      effective_protection: false,
      policy_source: "none",
      action: "allow",
      mandatory_locked: false,
      global_version: globalVersion,
      reason: "protection_disabled",
    };
  }

  // 4. Evaluate Mode A (Spoiler-Only) vs Mode B (Complete Movie Protection)
  if (movieMatch.matched) {
    const source: EffectivePolicyResult["policy_source"] =
      gm && (gm.is_mandatory || gs.mandatory_enforce_global_movies)
        ? "mandatory_global"
        : globalMovieProtected
        ? "global"
        : "personal";

    if (effectiveMode === "complete_movie_protection") {
      if (isRelevantMovieContent(text, isPortal)) {
        const action =
          fourTier === "heavy_spoiler" || fourTier === "critical_spoiler" || mandatoryLocked
            ? "hide"
            : "blur";
        return {
          platform: platformKey,
          global_platform_enabled: true,
          personal_platform_enabled: personalPlatformEnabled,
          website_blocked: false,
          movie_id: movieMatch.movieId,
          movie_title: movieMatch.movieTitle,
          global_movie_protected: globalMovieProtected,
          personal_movie_protected: personalMovieProtected,
          protection_mode: "complete_movie_protection",
          severity: fourTier === "no_spoiler" || fourTier === "mild_spoiler" ? "heavy_spoiler" : fourTier,
          effective_protection: true,
          policy_source: source,
          action,
          mandatory_locked: mandatoryLocked,
          global_version: globalVersion,
          reason: `complete_movie_protection:${movieMatch.matchType}`,
        };
      }
    } else {
      const minConf =
        bundle.personalSensitivity === "low"
          ? 0.72
          : bundle.personalSensitivity === "high"
          ? 0.42
          : 0.52;
      if (fourTier !== "no_spoiler" && mlPrediction.confidence >= minConf) {
        return {
          platform: platformKey,
          global_platform_enabled: true,
          personal_platform_enabled: personalPlatformEnabled,
          website_blocked: false,
          movie_id: movieMatch.movieId,
          movie_title: movieMatch.movieTitle,
          global_movie_protected: globalMovieProtected,
          personal_movie_protected: personalMovieProtected,
          protection_mode: "spoiler_only",
          severity: fourTier,
          effective_protection: true,
          policy_source: source,
          action: "blur",
          mandatory_locked: mandatoryLocked,
          global_version: globalVersion,
          reason: `spoiler_only:${movieMatch.matchType}`,
        };
      }
    }
  }

  // 5. General AI/ML Spoiler Protection (when no specific movie list matched)
  const minGeneralConf =
    bundle.personalSensitivity === "low"
      ? 0.80
      : bundle.personalSensitivity === "high"
      ? 0.48
      : 0.62;
  if (fourTier !== "no_spoiler" && mlPrediction.confidence >= minGeneralConf) {
    return {
      platform: platformKey,
      global_platform_enabled: true,
      personal_platform_enabled: personalPlatformEnabled,
      website_blocked: false,
      movie_id: null,
      movie_title: null,
      global_movie_protected: false,
      personal_movie_protected: false,
      protection_mode: effectiveMode,
      severity: fourTier,
      effective_protection: true,
      policy_source: "ai_ml",
      action: "blur",
      mandatory_locked: false,
      global_version: globalVersion,
      reason: `ai_ml:${bundle.personalSensitivity}`,
    };
  }

  return {
    platform: platformKey,
    global_platform_enabled: true,
    personal_platform_enabled: personalPlatformEnabled,
    website_blocked: false,
    movie_id: movieMatch.movieId,
    movie_title: movieMatch.movieTitle,
    global_movie_protected: globalMovieProtected,
    personal_movie_protected: personalMovieProtected,
    protection_mode: effectiveMode,
    severity: "no_spoiler",
    effective_protection: false,
    policy_source: "none",
    action: "allow",
    mandatory_locked: false,
    global_version: globalVersion,
    reason: "below_threshold_or_non_spoiler",
  };
}

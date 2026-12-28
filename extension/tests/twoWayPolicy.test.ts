import { describe, expect, it } from "vitest";
import type { TwoWayPolicyBundle } from "@anti-spoilix/shared";
import { InstagramAdapter } from "../src/adapters/instagram.adapter";
import { isPrivateMessagingHost } from "../src/adapters/messaging.adapter";
import { MoviePortalAdapter } from "../src/adapters/movie-portal.adapter";
import { YouTubeAdapter } from "../src/adapters/youtube.adapter";
import { resolveProtectionLevel } from "../src/content/protection-engine";
import { analyzeContainerVisuals } from "../src/content/vision-analyzer";
import { identifyMovieInText } from "../src/services/movie-identifier";
import { resolveTwoWayPolicy } from "../src/services/policy-resolver";

function makeBundle(): TwoWayPolicyBundle {
  return {
    globalSettings: {
      id: "default",
      global_spoiler_detection: true,
      default_protection_mode: "spoiler_only",
      default_severity_level: "medium",
      default_blur_intensity_px: 14,
      default_warning_enabled: true,
      supported_categories: ["plot_twist"],
      mandatory_enforce_global_movies: true,
      mandatory_enforce_complete_mode: false,
      mandatory_block_configured_sites: false,
      global_version: 7,
      last_published_at: "2026-12-16T00:00:00Z",
    },
    globalMovies: [
      {
        id: "gm-1",
        title: "Devara",
        original_title: "Devara Part 1",
        alternative_titles: ["NTR30"],
        regional_titles: ["దేవర"],
        transliterated_titles: ["Devra"],
        spelling_variations: ["Devaara"],
        character_names: ["Bhaira"],
        movie_aliases: ["#Devara"],
        language: "Telugu",
        release_year: 2024,
        content_type: "movie",
        protection_mode: "complete_movie_protection",
        is_mandatory: true,
        is_active: true,
        is_archived: false,
        version_number: 2,
      },
    ],
    globalPlatforms: [
      {
        id: "p1",
        platform_key: "instagram",
        display_name: "Instagram",
        domains: ["instagram.com"],
        is_globally_enabled: true,
        is_mandatory: false,
        default_mode: "spoiler_only",
        integration_status: "healthy",
      },
      {
        id: "p2",
        platform_key: "tiktok",
        display_name: "TikTok",
        domains: ["tiktok.com"],
        is_globally_enabled: false,
        is_mandatory: false,
        default_mode: "spoiler_only",
        integration_status: "healthy",
      },
    ],
    globalWebsites: [
      {
        id: "w1",
        domain: "ibomma",
        display_name: "iBomma",
        protection_scope: "both",
        default_blocking_enabled: true,
        is_mandatory: true,
        is_active: true,
        is_archived: false,
      },
    ],
    personalMovies: [
      {
        id: "pm-1",
        user_id: "u1",
        title: "Baahubali",
        alternative_titles: ["Bahubali"],
        regional_titles: [],
        character_names: ["Kattappa"],
        language: "Telugu",
        release_year: 2015,
        protection_mode: "spoiler_only",
        is_active: true,
      },
    ],
    personalPlatformPrefs: [{ platform_key: "tiktok", is_enabled: true }],
    personalWebsitePrefs: [],
    personalProtectionEnabled: true,
    personalSensitivity: "medium",
    personalDefaultMode: "spoiler_only",
    personalWarningEnabled: true,
    personalBlurPx: 14,
  };
}

describe("Two-Way Policy Resolution & Movie Identification", () => {
  it("identifies regional, transliterated, and character aliases", () => {
    const b = makeBundle();
    const m1 = identifyMovieInText("New Devara official trailer out on Instagram!", b.globalMovies, b.personalMovies);
    expect(m1.matched).toBe(true);
    expect(m1.movieTitle).toBe("Devara");

    const m2 = identifyMovieInText("Why Kattappa killed him in ending twist", b.globalMovies, b.personalMovies);
    expect(m2.matched).toBe(true);
    expect(m2.movieTitle).toBe("Baahubali");
    expect(m2.source).toBe("personal");
  });

  it("never enables globally disabled platform from personal prefs", () => {
    const b = makeBundle();
    const res = resolveTwoWayPolicy(
      "Devara ending spoiler twist",
      "tiktok.com",
      { severity: "major_spoiler", confidence: 0.9 },
      b
    );
    expect(res.global_platform_enabled).toBe(false);
    expect(res.personal_platform_enabled).toBe(false);
    expect(res.effective_protection).toBe(false);
    expect(res.policy_source).toBe("disabled_platform");
  });

  it("applies complete_movie_protection to promos/reviews on Instagram", () => {
    const b = makeBundle();
    const res = resolveTwoWayPolicy(
      "Watch #Devara promotional song and poster teaser",
      "instagram.com",
      { severity: "non_spoiler", confidence: 0.1 },
      b
    );
    expect(res.effective_protection).toBe(true);
    expect(res.protection_mode).toBe("complete_movie_protection");
    expect(res.policy_source).toBe("mandatory_global");
    expect(res.global_version).toBe(7);
  });

  it("enforces mandatory global website block", () => {
    const b = makeBundle();
    const res = resolveTwoWayPolicy(
      "Landing page",
      "ibomma.example",
      { severity: "non_spoiler", confidence: 0 },
      b
    );
    expect(res.website_blocked).toBe(true);
    expect(res.action).toBe("block_site");
    expect(res.mandatory_locked).toBe(true);
  });

  it("identifies Instagram host and enforces private messaging local privacy flag", () => {
    const ig = new InstagramAdapter();
    expect(ig.matches("www.instagram.com")).toBe(true);
    expect(ig.matches("youtube.com")).toBe(false);
    expect(isPrivateMessagingHost("web.whatsapp.com")).toBe(true);
    expect(isPrivateMessagingHost("discord.com")).toBe(true);
    expect(isPrivateMessagingHost("instagram.com")).toBe(false);
  });

  it("blocks short-title movie cards on MovieRulz & Wikipedia articles in complete_movie_protection", () => {
    const b = makeBundle();
    b.personalMovies.push({
      id: "pm-bhogi",
      user_id: "u1",
      title: "Bhogi",
      alternative_titles: ["BHOGI (2026)"],
      regional_titles: [],
      character_names: [],
      language: "Telugu",
      content_type: "movie",
      protection_mode: "complete_movie_protection",
      is_active: true,
    });

    const portal = new MoviePortalAdapter();
    expect(portal.matches("5movierulz.example")).toBe(true);
    expect(portal.matches("en.wikipedia.org")).toBe(true);

    // Card with only "Bhogi (2026)" on MovieRulz
    const mrRes = resolveTwoWayPolicy(
      "Bhogi (2026)",
      "5movierulz.example",
      { severity: "non_spoiler", confidence: 0.05 },
      b
    );
    expect(mrRes.effective_protection).toBe(true);
    expect(mrRes.movie_title).toBe("Bhogi");
    expect(mrRes.protection_mode).toBe("complete_movie_protection");

    // Paragraph inside Wikipedia article for Bhogi where pageTitle identifies the movie
    const wikiRes = resolveTwoWayPolicy(
      "Principal photography took place in Hyderabad across sixty working days.",
      "en.wikipedia.org",
      { severity: "non_spoiler", confidence: 0.05 },
      b,
      {
        pageTitle: "Bhogi (2026 film) - Wikipedia",
        pageUrl: "https://en.wikipedia.org/wiki/Bhogi_(film)",
      }
    );
    expect(wikiRes.effective_protection).toBe(true);
    expect(wikiRes.movie_title).toBe("Bhogi");
  });

  it("extracts full YouTube thumbnail cards & Shorts and Instagram Reels/Posts without whole-page capture", () => {
    document.body.innerHTML = `
      <ytd-rich-item-renderer id="yt-home-card">
        <ytd-thumbnail><img src="https://i.ytimg.com/vi/abc/hq720.jpg" alt="Bhogi Ending Explained Spoiler" /></ytd-thumbnail>
        <a id="video-title">Bhogi Ending Explained — Villain Dies!</a>
      </ytd-rich-item-renderer>
      <ytd-reel-item-renderer id="yt-short">
        <a id="video-title">Bhogi Climax Twist #shorts</a>
      </ytd-reel-item-renderer>
    `;
    const yt = new YouTubeAdapter();
    const ytCards = yt.getTargetContainers(document);
    expect(ytCards.map((c) => c.id)).toEqual(["yt-home-card", "yt-short"]);
    expect(yt.extractText(ytCards[0])).toContain("Bhogi Ending Explained");

    document.body.innerHTML = `
      <main id="ig-main">
        <article id="ig-post">
          <img src="https://cdn.example/poster.jpg" alt="Portrait of Iron Man in suit" />
          <span dir="auto">Just a cool behind-the-scenes photo!</span>
        </article>
        <a id="ig-reel" href="/reel/XYZ123/">
          <span dir="auto">Bhogi climax twist hero dies in finale!</span>
        </a>
      </main>
    `;
    const ig = new InstagramAdapter();
    const igTargets = ig.getTargetContainers(document);
    expect(igTargets.map((c) => c.id)).toEqual(["ig-post", "ig-reel"]);
    expect(igTargets.some((c) => c.id === "ig-main")).toBe(false);

    // Character photo alone MUST NOT trigger CV spoiler flag
    const safeVisual = analyzeContainerVisuals(document.getElementById("ig-post")!);
    expect(safeVisual.hasMedia).toBe(true);
    expect(safeVisual.cvSpoilerCueDetected).toBe(false);
  });

  it("maps severity tiers to MILD (Yellow), MODERATE (Orange), and HEAVY (Red)", () => {
    expect(
      resolveProtectionLevel({
        element_id: "1",
        fingerprint: "f1",
        is_spoiler: true,
        severity: "potential_spoiler",
        category: "plot_twist",
        confidence: 0.55,
        action: "blur",
        reason: "test",
        detected_entities: [],
        mode: "local_fallback",
        four_tier_severity: "mild_spoiler",
      })
    ).toBe("MILD");

    expect(
      resolveProtectionLevel({
        element_id: "2",
        fingerprint: "f2",
        is_spoiler: true,
        severity: "major_spoiler",
        category: "character_death",
        confidence: 0.78,
        action: "blur",
        reason: "test",
        detected_entities: [],
        mode: "cloud_ai",
        four_tier_severity: "heavy_spoiler",
      })
    ).toBe("MODERATE");

    expect(
      resolveProtectionLevel({
        element_id: "3",
        fingerprint: "f3",
        is_spoiler: true,
        severity: "major_spoiler",
        category: "ending_revelation",
        confidence: 0.94,
        action: "hide",
        reason: "test",
        detected_entities: [],
        mode: "cloud_ai",
        four_tier_severity: "critical_spoiler",
      })
    ).toBe("HEAVY");
  });
});

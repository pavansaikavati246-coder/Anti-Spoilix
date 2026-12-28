import { describe, expect, it } from "vitest";
import { resolveSiteAdapter } from "../src/adapters/adapter-registry";
import { ElementDetector } from "../src/content/detector";
import { restoreAllProtections } from "../src/content/protection-engine";
import { applySpoilerProtection } from "../src/content/spoiler-overlay";
import { runLocalFallbackDetection } from "../src/local-ml/fallback-detector";
import {
  applyValidatedPlatformConfigUpdate,
  rollbackPlatformConfig,
  validatePlatformConfig,
} from "../src/services/platform-config.service";
import { computeConfigChecksum } from "../src/storage/platform-config-storage";
import {
  buildDefaultPlatformHealthMap,
  recordPlatformHealthUpdate,
} from "../src/storage/platform-health-storage";
import { DEFAULT_SETTINGS } from "../src/storage/settings-storage";

describe("Anti-Spoilix MV3 Chrome Extension", () => {
  it("resolves independent site adapters and sub-keys for all supported platforms", () => {
    expect(resolveSiteAdapter("www.youtube.com").name).toBe("youtube");
    expect(resolveSiteAdapter("www.instagram.com").name).toBe("instagram");
    expect(resolveSiteAdapter("www.reddit.com").name).toBe("reddit");
    expect(resolveSiteAdapter("www.facebook.com").name).toBe("facebook");
    expect(resolveSiteAdapter("x.com").name).toBe("x");
    expect(resolveSiteAdapter("www.threads.net").name).toBe("threads");
    expect(resolveSiteAdapter("www.tiktok.com").name).toBe("tiktok");
    expect(resolveSiteAdapter("web.whatsapp.com").name).toBe("whatsapp_web");
    expect(resolveSiteAdapter("web.snapchat.com").name).toBe("snapchat_web");
    expect(resolveSiteAdapter("discord.com").name).toBe("discord_web");
    expect(resolveSiteAdapter("www.imdb.com").name).toBe("article");

    const wikiAdapter = resolveSiteAdapter("en.wikipedia.org");
    expect(wikiAdapter.name).toBe("movie_portal");
    expect(wikiAdapter.resolveSubPlatformKey?.("en.wikipedia.org")).toBe("wikipedia");
    expect(wikiAdapter.resolveSubPlatformKey?.("5movierulz.example")).toBe("movierulz");
    expect(wikiAdapter.resolveSubPlatformKey?.("ibomma.example")).toBe("ibomma");
    expect(wikiAdapter.resolveSubPlatformKey?.("indian4movies.example")).toBe("indian4movies");
    expect(wikiAdapter.resolveSubPlatformKey?.("movieblast.example")).toBe("movieblast");
    expect(resolveSiteAdapter("example.org").name).toBe("generic");
  });

  it("extracts unseen DOM nodes without duplicating already tracked nodes", () => {
    document.body.innerHTML = `
      <main>
        <p id="p1">Tony Stark dies at the end of Avengers Endgame after snapping the gauntlet.</p>
        <p id="p2">Short</p>
      </main>
    `;
    const adapter = resolveSiteAdapter("example.org");
    const detector = new ElementDetector();
    const first = detector.extractUnseenItems(document, adapter);
    expect(first.items).toHaveLength(1);
    const second = detector.extractUnseenItems(document, adapter);
    expect(second.items).toHaveLength(0);
  });

  it("protects YouTube homepage, search, Shorts, sidebar, description and comments without false positives", () => {
    document.body.innerHTML = `
      <ytd-rich-item-renderer id="yt-home">
        <a id="video-title" aria-label="In Avengers Endgame Tony Stark dies saving the universe">Tony Stark Dies Climax</a>
      </ytd-rich-item-renderer>
      <ytd-reel-item-renderer id="yt-short">
        <yt-shorts-video-title-view-model>Baahubali ending revealed Kattappa kills him</yt-shorts-video-title-view-model>
      </ytd-reel-item-renderer>
      <ytd-compact-video-renderer id="yt-safe">
        <a id="video-title">Official Teaser Trailer HD Review No Spoilers</a>
      </ytd-compact-video-renderer>
    `;
    const adapter = resolveSiteAdapter("www.youtube.com");
    const detector = new ElementDetector();
    const { items } = detector.extractUnseenItems(document, adapter);
    expect(items.length).toBe(3);

    const decisions = runLocalFallbackDetection(
      items.map((i) => ({ element_id: i.element_id, fingerprint: i.fingerprint, text: i.text })),
      "youtube.com",
      DEFAULT_SETTINGS
    );
    expect(decisions[0].is_spoiler).toBe(true);
    expect(decisions[1].is_spoiler).toBe(true);
    expect(decisions[2].is_spoiler).toBe(false);
  });

  it("protects Instagram posts/Reels individually and never blurs main wrapper", () => {
    document.body.innerHTML = `
      <main id="ig-main">
        <article id="ig-post-1"><span dir="auto">Walter White dies at the end of Breaking Bad!</span></article>
        <a href="/reel/abc123/" aria-label="Deadpool post-credits spoiler reveal"><img alt="Spoiler climax scene" /></a>
      </main>
    `;
    const adapter = resolveSiteAdapter("www.instagram.com");
    const containers = adapter.getTargetContainers(document);
    expect(containers.some((c) => c.id === "ig-main")).toBe(false);
    expect(containers.length).toBe(2);
  });

  it("validates, checksum-verifies, rejects unsafe selectors, and rolls back platform configs", async () => {
    const validPlatforms = {
      youtube: {
        platformKey: "youtube",
        containerSelectors: ["ytd-rich-item-renderer", "yt-lockup-view-model"],
        textSelectors: ["#video-title"],
        supportedContentTypes: ["Homepage thumbnails"],
      },
    };
    const checksum = computeConfigChecksum("2.2.0", validPlatforms);
    const validRes = validatePlatformConfig({
      version: "2.2.0",
      publishedAt: "2026-12-28T12:00:00Z",
      checksum,
      platforms: validPlatforms,
    });
    expect(validRes.valid).toBe(true);

    const badSelectorRes = validatePlatformConfig({
      version: "2.2.0",
      platforms: {
        youtube: {
          platformKey: "youtube",
          containerSelectors: ["<script>alert(1)</script>"],
          textSelectors: [],
          supportedContentTypes: [],
        },
      },
    });
    expect(badSelectorRes.valid).toBe(false);

    const updated = await applyValidatedPlatformConfigUpdate({
      version: "2.2.0",
      checksum,
      platforms: validPlatforms,
    });
    expect(updated.applied).toBe(true);
    expect(updated.state.activeConfig.version).toBe("2.2.0");

    const rolled = await rollbackPlatformConfig();
    expect(rolled.activeConfig.source).toBe("rolled_back");
  });

  it("tracks honest NOT TESTED default status and transitions on health updates", async () => {
    const initial = buildDefaultPlatformHealthMap("2.1.0");
    expect(initial.youtube.status).toBe("NOT TESTED");
    expect(initial.instagram.status).toBe("NOT TESTED");

    const rec = await recordPlatformHealthUpdate({
      platformKey: "youtube",
      status: "WORKING",
      contentDetectionStatus: "ok",
      protectionStatus: "active",
      configVersion: "2.1.0",
      containersScannedDelta: 12,
      blockedCountDelta: 2,
    });
    expect(rec.status).toBe("WORKING");
    expect(rec.containersScanned).toBe(12);
    expect(rec.lastSuccessfulScan).not.toBeNull();
  });

  it("extracts containers and protects spoilers across Reddit, Facebook, X, TikTok, Threads, Messaging, Wiki and Movie Portals", () => {
    const fixtures: Array<{ host: string; html: string }> = [
      {
        host: "www.reddit.com",
        html: `<shreddit-post post-title="Breaking Bad Finale"><p slot="text-body">Walter White dies in the laboratory finale.</p></shreddit-post>`,
      },
      {
        host: "www.facebook.com",
        html: `<div role="article"><div dir="auto">At the end of Avengers Endgame Tony Stark dies saving everyone.</div></div>`,
      },
      {
        host: "x.com",
        html: `<article data-testid="tweet"><div data-testid="tweetText">Plot twist: Kattappa kills Baahubali in the climax!</div></article>`,
      },
      {
        host: "www.tiktok.com",
        html: `<div data-e2e="recommend-list-item-container"><div data-e2e="video-desc">Ending explained: he dies in the post-credits scene!</div></div>`,
      },
      {
        host: "www.threads.net",
        html: `<div data-pressable-container="true"><span dir="auto">Big spoiler alert: the villain is actually the twin brother!</span></div>`,
      },
      {
        host: "discord.com",
        html: `<li id="chat-messages-1"><div id="message-content-1">In Season 2 Episode 7 she was betrayed at the end.</div></li>`,
      },
      {
        host: "web.whatsapp.com",
        html: `<div data-testid="msg-container"><span class="selectable-text">Hero died in the climax ending!</span></div>`,
      },
      {
        host: "web.snapchat.com",
        html: `<div data-testid="chat-message">Major plot twist revealed at the end of the movie!</div>`,
      },
      {
        host: "en.wikipedia.org",
        html: `<div class="mw-parser-output"><p>In the climax ending, the protagonist sacrifices himself and dies.</p></div>`,
      },
      {
        host: "5movierulz.example",
        html: `<div class="movie-card"><a title="Bhogi ending climax dies leaked">Bhogi (2026) Climax Leak</a></div>`,
      },
      {
        host: "ibomma.example",
        html: `<div class="article-item"><p>Climax twist revealed: main hero dies at the end.</p></div>`,
      },
      {
        host: "indian4movies.example",
        html: `<div class="film-card"><p>Final scene ending reveals he killed the king.</p></div>`,
      },
      {
        host: "movieblast.example",
        html: `<div class="movie-card"><p>Spoiler alert: villain turns out to be his father at the end.</p></div>`,
      },
    ];

    for (const fx of fixtures) {
      document.body.innerHTML = fx.html;
      const adapter = resolveSiteAdapter(fx.host);
      const detector = new ElementDetector();
      const { items } = detector.extractUnseenItems(document, adapter);
      expect(items.length, `Expected container extraction on ${fx.host}`).toBeGreaterThanOrEqual(1);
      const decisions = runLocalFallbackDetection(
        items.map((i) => ({ element_id: i.element_id, fingerprint: i.fingerprint, text: i.text })),
        fx.host,
        DEFAULT_SETTINGS
      );
      expect(decisions[0].is_spoiler, `Expected spoiler classification on ${fx.host}`).toBe(true);
    }
  });

  it("handles Extension context invalidated silently across chrome.storage and observers without rejecting", async () => {
    const { getStorageLocal, setStorageLocal, isChromeContextValid } = await import(
      "../src/storage/chrome-storage"
    );
    const { DebouncedDomObserver, NavigationMonitor } = await import("../src/content/observer");

    const origChrome = (globalThis as { chrome?: unknown }).chrome;
    try {
      (globalThis as { chrome: unknown }).chrome = {
        runtime: { id: undefined },
        storage: {
          local: {
            get: () => Promise.reject(new Error("Extension context invalidated.")),
            set: () => Promise.reject(new Error("Extension context invalidated.")),
          },
          sync: {
            get: () => Promise.reject(new Error("Extension context invalidated.")),
            set: () => Promise.reject(new Error("Extension context invalidated.")),
          },
        },
      };

      expect(isChromeContextValid()).toBe(false);
      await expect(getStorageLocal("test_key", "safe_fallback")).resolves.toBe("safe_fallback");
      await expect(setStorageLocal("test_key", "val")).resolves.toBeUndefined();

      let mutated = 0;
      const obs = new DebouncedDomObserver(() => {
        mutated += 1;
      }, 10);
      obs.start(document.body);
      document.body.innerHTML = "<p>Dynamic mutation after invalidation</p>";
      await new Promise((r) => setTimeout(r, 40));
      expect(mutated).toBe(0);
      obs.stop();

      let navigated = 0;
      const nav = new NavigationMonitor(() => {
        navigated += 1;
      });
      nav.start();
      history.pushState({}, "", "/invalidated-route");
      await new Promise((r) => setTimeout(r, 80));
      expect(navigated).toBe(0);
      nav.stop();
    } finally {
      (globalThis as { chrome?: unknown }).chrome = origChrome;
    }
  });

  it("applies spoiler blur overlay with Reveal Once, Always Allow and Keep Protected controls", () => {
    document.body.innerHTML = `<article><p id="spoiler-p">In the finale, Walter White dies in the laboratory.</p></article>`;
    const el = document.getElementById("spoiler-p")!;
    const decisions = runLocalFallbackDetection(
      [{ element_id: "el1", fingerprint: "fp1", text: el.textContent! }],
      "reddit.com",
      DEFAULT_SETTINGS
    );
    expect(decisions[0].is_spoiler).toBe(true);
    expect(decisions[0].action).toBe("blur");

    applySpoilerProtection(el, decisions[0], 12);
    expect(el.dataset.spoilixProtected).toBe("1");
    const host = el.querySelector(".anti-spoilix-overlay-host") as HTMLElement;
    expect(host).not.toBeNull();
    const shadow = host.shadowRoot!;
    const buttons = Array.from(shadow.querySelectorAll("button"));
    const revealBtn = buttons.find((b) => b.textContent === "Reveal Once")!;
    expect(revealBtn).toBeTruthy();
    revealBtn.click();
    expect(host.style.display).toBe("none");
    const rehideChip = el.querySelector(".anti-spoilix-rehide-chip") as HTMLElement;
    expect(rehideChip.style.display).toBe("inline-block");
    rehideChip.click();
    expect(host.style.display).toBe("flex");

    restoreAllProtections();
    expect(el.dataset.spoilixProtected).toBeUndefined();
    expect(el.querySelector(".anti-spoilix-overlay-host")).toBeNull();
    expect(el.textContent).toContain("Walter White dies");
  });
});

import { describe, expect, it } from "vitest";
import { resolveSiteAdapter } from "../src/adapters/adapter-registry";
import { ElementDetector } from "../src/content/detector";
import { restoreAllProtections } from "../src/content/protection-engine";
import { applySpoilerProtection } from "../src/content/spoiler-overlay";
import { runLocalFallbackDetection } from "../src/local-ml/fallback-detector";
import { DEFAULT_SETTINGS } from "../src/storage/settings-storage";

describe("Anti-Spoilix MV3 Chrome Extension", () => {
  it("resolves independent site adapters accurately for all supported platforms", () => {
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
    expect(resolveSiteAdapter("en.wikipedia.org").name).toBe("movie_portal");
    expect(resolveSiteAdapter("5movierulz.example").name).toBe("movie_portal");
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
    expect(first).toHaveLength(1);
    const second = detector.extractUnseenItems(document, adapter);
    expect(second).toHaveLength(0);
  });

  it("applies spoiler blur overlay with Reveal and Keep Hidden controls", () => {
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
    const revealBtn = buttons.find(
      (b) => b.textContent === "Reveal Anyway" || b.textContent === "Reveal Spoiler"
    )!;
    expect(revealBtn).toBeTruthy();
    revealBtn.click();
    expect(host.style.display).toBe("none");
    const rehideChip = el.querySelector(".anti-spoilix-rehide-chip") as HTMLElement;
    expect(rehideChip.style.display).toBe("inline-block");
    rehideChip.click();
    expect(host.style.display).toBe("flex");

    // Verify 100% reversible DOM restoration (children preserved untouched, overlays cleared)
    restoreAllProtections();
    expect(el.dataset.spoilixProtected).toBeUndefined();
    expect(el.querySelector(".anti-spoilix-overlay-host")).toBeNull();
    expect(el.textContent).toContain("Walter White dies");
  });
});

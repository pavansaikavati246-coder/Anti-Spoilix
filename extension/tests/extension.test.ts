import { describe, expect, it } from "vitest";
import { resolveSiteAdapter } from "../src/adapters/adapter-registry";
import { ElementDetector } from "../src/content/detector";
import { applySpoilerProtection } from "../src/content/spoiler-overlay";
import { runLocalFallbackDetection } from "../src/local-ml/fallback-detector";
import { DEFAULT_SETTINGS } from "../src/storage/settings-storage";

describe("Anti-Spoilix MV3 Chrome Extension", () => {
  it("resolves site adapters accurately", () => {
    expect(resolveSiteAdapter("www.youtube.com").name).toBe("youtube");
    expect(resolveSiteAdapter("www.reddit.com").name).toBe("reddit");
    expect(resolveSiteAdapter("x.com").name).toBe("social");
    expect(resolveSiteAdapter("www.imdb.com").name).toBe("article");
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
  });
});

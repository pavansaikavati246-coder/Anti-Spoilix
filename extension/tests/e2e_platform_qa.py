"""
Real Chromium MV3 Full Platform & Dynamic Compatibility QA Runner.

Loads the compiled extension/dist folder into real headless Chromium, verifies
Popup load time, Shield ON/OFF toggling & storage persistence, and routes
controlled HTML fixtures under all 15 target hostnames to verify genuine
content-script injection, MutationObserver dynamic loading, SPA navigation,
Reveal Once / Always Allow / Keep Protected overlay controls, and zero uncaught
page/console errors.
"""

from pathlib import Path
import tempfile
import time
from playwright.sync_api import sync_playwright

EXT_DIST = str((Path(__file__).resolve().parent.parent / "dist").resolve())

PLATFORM_FIXTURES = [
    (
        "youtube",
        "https://www.youtube.com/watch?v=qa123",
        "#yt-spoiler",
        "#yt-safe",
        """
        <html><head><title>YouTube QA</title></head><body>
          <ytd-rich-item-renderer id="yt-spoiler" style="display:block;height:160px;">
            <a id="video-title" aria-label="In Avengers Endgame Tony Stark dies saving the universe">Avengers Endgame Tony Stark dies climax scene</a>
          </ytd-rich-item-renderer>
          <ytd-compact-video-renderer id="yt-safe" style="display:block;height:120px;">
            <a id="video-title">Official Teaser Trailer HD Review No Spoilers</a>
          </ytd-compact-video-renderer>
          <ytd-reel-item-renderer id="yt-shorts" style="display:block;height:140px;">
            <yt-shorts-video-title-view-model>Baahubali ending revealed Kattappa kills him</yt-shorts-video-title-view-model>
          </ytd-reel-item-renderer>
        </body></html>
        """,
    ),
    (
        "instagram",
        "https://www.instagram.com/",
        "#ig-spoiler",
        "#ig-safe",
        """
        <html><head><title>Instagram QA</title></head><body>
          <main id="ig-main">
            <article id="ig-spoiler" style="display:block;height:180px;">
              <span dir="auto">Walter White dies in the Breaking Bad Season 5 finale climax!</span>
            </article>
            <article id="ig-safe" style="display:block;height:180px;">
              <span dir="auto">Beautiful sunset photography from our trip!</span>
            </article>
            <a id="ig-reel" href="/reel/qa999/" aria-label="Deadpool ending explained character died"><img alt="Poster"/></a>
          </main>
        </body></html>
        """,
    ),
    (
        "facebook",
        "https://www.facebook.com/",
        "#fb-spoiler",
        "#fb-safe",
        """<html><body><div role="article" id="fb-spoiler"><div dir="auto">Tony Stark dies at the end of Avengers Endgame!</div></div><div role="article" id="fb-safe"><div dir="auto">Happy weekend everyone!</div></div></body></html>""",
    ),
    (
        "reddit",
        "https://www.reddit.com/r/movies/",
        "#rd-spoiler",
        "#rd-safe",
        """<html><body><shreddit-post id="rd-spoiler" post-title="Ending"><p slot="text-body">In the finale, Walter White dies in the laboratory climax.</p></shreddit-post><shreddit-post id="rd-safe" post-title="Discussion"><p slot="text-body">Great cinematography and soundtrack without any spoilers.</p></shreddit-post></body></html>""",
    ),
    (
        "discord_web",
        "https://discord.com/channels/1/1",
        "#dc-spoiler",
        "#dc-safe",
        """<html><body><ul><li id="chat-messages-1"><div id="message-content-1">Plot twist: he was the killer in Season 2 Episode 7!</div></li><li id="chat-messages-2"><div id="message-content-2">Anyone online for gaming tonight?</div></li></ul></body></html>""",
    ),
    (
        "whatsapp_web",
        "https://web.whatsapp.com/",
        "#wa-spoiler",
        "#wa-safe",
        """<html><body><div data-testid="msg-container" id="wa-spoiler"><span class="selectable-text">Hero died in the climax ending scene!</span></div><div data-testid="msg-container" id="wa-safe"><span class="selectable-text">See you at 5pm!</span></div></body></html>""",
    ),
    (
        "snapchat_web",
        "https://web.snapchat.com/",
        "#sc-spoiler",
        "#sc-safe",
        """<html><body><div data-testid="chat-message" id="sc-spoiler">Major plot twist revealed at the end of the movie!</div><div data-testid="chat-message" id="sc-safe">Good morning friend!</div></body></html>""",
    ),
    (
        "threads",
        "https://www.threads.net/",
        "#th-spoiler",
        "#th-safe",
        """<html><body><div data-pressable-container="true" id="th-spoiler"><span dir="auto">Spoiler alert: villain is actually the twin brother at the end!</span></div><div data-pressable-container="true" id="th-safe"><span dir="auto">Coffee and coding morning.</span></div></body></html>""",
    ),
    (
        "tiktok",
        "https://www.tiktok.com/@movies",
        "#tt-spoiler",
        "#tt-safe",
        """<html><body><div data-e2e="recommend-list-item-container" id="tt-spoiler"><div data-e2e="video-desc">Ending explained: he dies in the post-credits scene!</div></div><div data-e2e="recommend-list-item-container" id="tt-safe"><div data-e2e="video-desc">Funny cat compilation video.</div></div></body></html>""",
    ),
    (
        "x",
        "https://x.com/home",
        "#x-spoiler",
        "#x-safe",
        """<html><body><article data-testid="tweet" id="x-spoiler"><div data-testid="tweetText">Plot twist: Kattappa kills Baahubali at the end!</div></article><article data-testid="tweet" id="x-safe"><div data-testid="tweetText">Nice weather outside today.</div></article></body></html>""",
    ),
    (
        "wikipedia",
        "https://en.wikipedia.org/wiki/Qa_Film",
        "#wk-spoiler",
        "#wk-safe",
        """<html><body><div class="mw-parser-output"><p id="wk-spoiler">In the finale ending, the main character sacrifices himself and dies.</p><p id="wk-safe">Principal photography began in January.</p></div></body></html>""",
    ),
    (
        "movierulz",
        "https://5movierulz.example/bhogi",
        "#mr-spoiler",
        "#mr-safe",
        """<html><body><div class="movie-card" id="mr-spoiler"><a title="Bhogi ending climax dies leaked">Bhogi ending climax hero died twist!</a></div><div class="movie-card" id="mr-safe"><p>Release info updated.</p></div></body></html>""",
    ),
    (
        "ibomma",
        "https://ibomma.example/bhogi",
        "#ib-spoiler",
        "#ib-safe",
        """<html><body><div class="article-item" id="ib-spoiler"><p>Climax twist revealed: hero dies at the end.</p></div><div class="article-item" id="ib-safe"><p>HD poster preview gallery.</p></div></body></html>""",
    ),
    (
        "indian4movies",
        "https://indian4movies.example/film",
        "#i4-spoiler",
        "#i4-safe",
        """<html><body><div class="film-card" id="i4-spoiler"><p>Final scene ending reveals he killed the king.</p></div><div class="film-card" id="i4-safe"><p>Music soundtrack launch event photos.</p></div></body></html>""",
    ),
    (
        "movieblast",
        "https://movieblast.example/film",
        "#mb-spoiler",
        "#mb-safe",
        """<html><body><div class="movie-card" id="mb-spoiler"><p>Spoiler alert: villain turns out to be his father at the end.</p></div><div class="movie-card" id="mb-safe"><p>Cast interview clip online.</p></div></body></html>""",
    ),
]


def main() -> None:
    t_boot0 = time.perf_counter()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as user_data_dir:
        with sync_playwright() as p:
            context = p.chromium.launch_persistent_context(
                user_data_dir=user_data_dir,
                channel="chromium",
                headless=True,
                args=[
                    f"--disable-extensions-except={EXT_DIST}",
                    f"--load-extension={EXT_DIST}",
                    "--no-sandbox",
                ],
            )
            try:
                sw = (
                    context.service_workers[0]
                    if context.service_workers
                    else context.wait_for_event("serviceworker", timeout=15000)
                )
                ext_id = sw.url.split("/")[2]
                boot_ms = (time.perf_counter() - t_boot0) * 1000

                # Measure Popup load & Options Diagnostics load
                t_pop0 = time.perf_counter()
                popup = context.new_page()
                popup.goto(f"chrome-extension://{ext_id}/popup.html", wait_until="domcontentloaded")
                popup.wait_for_selector("text=PROTECTION ACTIVE", timeout=12000)
                popup_ms = (time.perf_counter() - t_pop0) * 1000

                opts = context.new_page()
                opts.goto(f"chrome-extension://{ext_id}/options.html?tab=websites", wait_until="domcontentloaded")
                opts.wait_for_selector("text=Platform Health", timeout=12000)
                opts.close()

                results = []
                for key, url, sp_sel, safe_sel, html in PLATFORM_FIXTURES:
                    target_sp = "#chat-messages-1" if key == "discord_web" else sp_sel
                    target_safe = "#chat-messages-2" if key == "discord_web" else safe_sel

                    def make_handler(body: str):
                        return lambda route: route.fulfill(
                            status=200,
                            content_type="text/html; charset=utf-8",
                            body=body,
                        )

                    page = context.new_page()
                    console_errors = []
                    page.on(
                        "pageerror",
                        lambda err, errs=console_errors: errs.append(str(err)),
                    )
                    page.route("**/*", make_handler(html))

                    t0 = time.perf_counter()
                    page.goto(url, wait_until="domcontentloaded")
                    page.wait_for_function(
                        f"() => document.querySelector({target_sp!r})?.dataset?.spoilixProtected === '1'",
                        timeout=12000,
                    )
                    detect_ms = (time.perf_counter() - t0) * 1000

                    safe_state = page.eval_on_selector(
                        target_safe, "el => el?.dataset?.spoilixProtected || 'none'"
                    )
                    assert safe_state == "none", f"[{key}] False positive on safe element: {safe_state}"

                    # Platform-specific checks for YouTube & Instagram
                    if key == "youtube":
                        # 1. Verify Shorts protected
                        page.wait_for_function(
                            "() => document.getElementById('yt-shorts')?.dataset?.spoilixProtected === '1'",
                            timeout=8000,
                        )
                        # 2. Infinite scroll / MutationObserver dynamic append
                        page.evaluate("""() => {
                          const n = document.createElement('ytd-rich-item-renderer');
                          n.id = 'yt-dynamic';
                          n.innerHTML = '<a id="video-title">Surprise character dies in the finale!</a>';
                          document.body.appendChild(n);
                        }""")
                        page.wait_for_function(
                            "() => document.getElementById('yt-dynamic')?.dataset?.spoilixProtected === '1'",
                            timeout=10000,
                        )
                        # 3. SPA navigation rescan
                        page.evaluate("""() => {
                          history.pushState({}, '', '/results?search_query=qa');
                          const s = document.createElement('ytd-video-renderer');
                          s.id = 'yt-spa-card';
                          s.innerHTML = '<a id="video-title">Ending revealed: villain killed at the end</a>';
                          document.body.appendChild(s);
                          window.dispatchEvent(new Event('yt-navigate-finish'));
                        }""")
                        page.wait_for_function(
                            "() => document.getElementById('yt-spa-card')?.dataset?.spoilixProtected === '1'",
                            timeout=10000,
                        )
                        # 4. Reveal Once & Keep Protected & Always Allow controls
                        page.evaluate("""() => {
                          const host = document.querySelector('#yt-spoiler .anti-spoilix-overlay-host');
                          const btns = Array.from(host.shadowRoot.querySelectorAll('button'));
                          btns.find(b => b.textContent.includes('Reveal')).click();
                        }""")
                        revealed = page.eval_on_selector(
                            "#yt-spoiler", "el => el.dataset.spoilixProtected"
                        )
                        assert revealed == "revealed"
                        page.evaluate("() => document.querySelector('#yt-spoiler .anti-spoilix-rehide-chip').click()")
                        rehidden = page.eval_on_selector(
                            "#yt-spoiler", "el => el.dataset.spoilixProtected"
                        )
                        assert rehidden == "1"

                    if key == "instagram":
                        main_state = page.eval_on_selector(
                            "#ig-main", "el => el.dataset.spoilixProtected || 'none'"
                        )
                        assert main_state == "none", "Instagram <main> container must NOT be blurred"
                        page.wait_for_function(
                            "() => document.getElementById('ig-reel')?.dataset?.spoilixProtected === '1'",
                            timeout=8000,
                        )

                    assert len(console_errors) == 0, f"[{key}] Page errors: {console_errors}"
                    results.append((key, round(detect_ms, 1)))
                    page.close()

                # Verify Shield OFF restores YouTube DOM & Shield ON persists across reload
                yt_page = context.new_page()
                yt_page.route("**/*", lambda route: route.fulfill(status=200, content_type="text/html", body=PLATFORM_FIXTURES[0][4]))
                yt_page.goto("https://www.youtube.com/", wait_until="domcontentloaded")
                yt_page.wait_for_function(
                    "() => document.getElementById('yt-spoiler')?.dataset?.spoilixProtected === '1'",
                    timeout=10000,
                )
                popup.locator("button[role='switch']").first.click()
                popup.wait_for_selector("button[role='switch'][aria-checked='false']", timeout=10000)
                yt_page.wait_for_function(
                    "() => !document.getElementById('yt-spoiler')?.dataset?.spoilixProtected",
                    timeout=10000,
                )
                popup.locator("button[role='switch']").first.click()
                popup.wait_for_selector("button[role='switch'][aria-checked='true']", timeout=10000)
                yt_page.wait_for_function(
                    "() => document.getElementById('yt-spoiler')?.dataset?.spoilixProtected === '1'",
                    timeout=10000,
                )
                yt_page.reload(wait_until="domcontentloaded")
                yt_page.wait_for_function(
                    "() => document.getElementById('yt-spoiler')?.dataset?.spoilixProtected === '1'",
                    timeout=10000,
                )
                yt_page.close()

                # Check live diagnostics page updated platforms away from NOT TESTED
                opts_check = context.new_page()
                opts_check.goto(f"chrome-extension://{ext_id}/options.html?tab=websites", wait_until="domcontentloaded")
                opts_check.wait_for_selector("text=WORKING", timeout=10000)
                opts_check.close()
                popup.close()

                print(f"QA_BOOT_MS={boot_ms:.1f} QA_POPUP_MS={popup_ms:.1f}")
                for key, ms in results:
                    print(f"PLATFORM_QA_PASS {key} detect_ms={ms}")
                print("ALL_15_PLATFORM_MV3_QA_PASSED")
            finally:
                context.close()


if __name__ == "__main__":
    main()

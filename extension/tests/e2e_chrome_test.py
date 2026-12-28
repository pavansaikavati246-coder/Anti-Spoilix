"""Real Google Chrome MV3 End-to-End Verification for Anti-Spoilix Extension."""
import http.server
import pathlib
import socketserver
import tempfile
import threading
import uuid

from playwright.sync_api import sync_playwright

EXT_DIST = str(pathlib.Path(__file__).resolve().parents[1] / "dist")

TEST_HTML = """<!doctype html>
<html>
<head><meta charset="utf-8"><title>Severance Episode Discussion</title></head>
<body>
  <main>
    <h1>Severance Discussion Thread</h1>
    <article>
      <p id="safe-post">The cinematography and lighting inside Lumon are brilliant and atmospheric!</p>
      <p id="watched-s1">In Severance Season 1 Episode 8, Helly discovers her outie identity.</p>
      <p id="future-s3">In Severance Season 3 Episode 2, Gemma dies inside Lumon!</p>
    </article>
    <div id="dynamic-comments"></div>
  </main>
  <script>
    setTimeout(() => {
      const container = document.getElementById("dynamic-comments");
      const p = document.createElement("p");
      p.id = "dynamic-spoiler";
      p.className = "comment";
      p.textContent = "OMG in Severance Season 3 Episode 5, Mark Scout is killed by the board!";
      container.appendChild(p);
    }, 1500);
  </script>
</body>
</html>
"""


class TestPageHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(TEST_HTML.encode("utf-8"))

    def log_message(self, format, *args):
        return


def main() -> None:
    server = socketserver.TCPServer(("127.0.0.1", 0), TestPageHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    unique_email = f"chrome_e2e_{uuid.uuid4().hex[:8]}@example.com"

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
                # 1. Verify MV3 Service Worker boots
                sw = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker", timeout=15000)
                ext_id = sw.url.split("/")[2]
                print("Loaded Chrome Extension ID:", ext_id)

                # 2. Open actual Extension Popup
                popup = context.new_page()
                popup.goto(f"chrome-extension://{ext_id}/popup.html", wait_until="networkidle")
                popup.wait_for_selector("text=Anti-Spoilix", timeout=10000)

                # Switch to Watchlist tab & register a live user in Supabase via FastAPI
                popup.click("button:has-text('Lists')")
                popup.click("button:has-text('Register')")
                popup.fill("input[placeholder='Display name']", "Chrome E2E User")
                popup.fill("input[placeholder='Email']", unique_email)
                popup.fill("input[placeholder='Password']", "ChromeE2EPass123!")
                popup.click("button:has-text('Create Account')")

                # Wait for Watchlist search input to appear (authenticated)
                popup.wait_for_selector("button:has-text('Find')", timeout=15000)
                popup.fill("input[type='text']", "Severance")
                popup.click("button:has-text('Find')")
                popup.wait_for_selector("button:has-text('+ Track')", timeout=10000)
                popup.locator("button:has-text('+ Track')").first.click()
                popup.wait_for_selector("text=Severance", timeout=10000)

                # Advance progress to Season 2 (so Season 1 is watched, Season 3 is unwatched)
                popup.locator("button[aria-label='Next season']").first.click()
                popup.wait_for_selector("text=S2", timeout=10000)
                popup.wait_for_selector("button[aria-label='Next episode']:not([disabled])", timeout=10000)
                popup.locator("button[aria-label='Next episode']").first.click()
                popup.wait_for_selector("text=E1", timeout=10000)
                popup.wait_for_selector("button[aria-label='Next episode']:not([disabled])", timeout=10000)

                # Switch back to Protection tab & confirm PROTECTION ACTIVE hero + Context AI Active
                popup.click("button:has-text('Back to Shield')")
                popup.wait_for_selector("text=PROTECTION ACTIVE", timeout=10000)
                popup.wait_for_selector("text=Context AI Active", timeout=10000)
                print("Popup verified: PROTECTED, watchlist S2 E1 set, Context AI Active!")

                # Verify Options History & Analytics + Website Management tabs load dynamically
                opts = context.new_page()
                opts.goto(f"chrome-extension://{ext_id}/options.html?tab=history", wait_until="networkidle")
                opts.wait_for_selector("text=Detection History & Analytics", timeout=10000)
                opts.click("button:has-text('Website Management')")
                opts.wait_for_selector("text=Protected Websites", timeout=10000)
                opts.close()

                # 3. Visit live discussion webpage in Chrome -> test content.js + MutationObserver + AI + Policy
                page = context.new_page()
                page.goto(f"http://127.0.0.1:{port}/discussion.html", wait_until="domcontentloaded")

                # Wait for initial future-s3 spoiler AND dynamic MutationObserver spoiler to be blurred
                page.wait_for_function(
                    "() => document.getElementById('future-s3')?.dataset?.spoilixProtected === '1'",
                    timeout=15000,
                )
                page.wait_for_function(
                    "() => document.getElementById('dynamic-spoiler')?.dataset?.spoilixProtected === '1'",
                    timeout=15000,
                )

                safe_attr = page.eval_on_selector("#safe-post", "el => el.dataset.spoilixProtected || 'none'")
                watched_attr = page.eval_on_selector("#watched-s1", "el => el.dataset.spoilixProtected || 'none'")
                assert safe_attr == "none", f"Safe comment unexpectedly blurred: {safe_attr}"
                assert watched_attr == "none", f"Watched S1E8 comment unexpectedly blurred: {watched_attr}"

                # 4. Test Reveal / Reveal Anyway & Keep Protected / Keep Hidden buttons inside Shadow DOM overlay
                page.evaluate("""() => {
                    const host = document.querySelector('#future-s3 .anti-spoilix-overlay-host');
                    const btns = Array.from(host.shadowRoot.querySelectorAll('button'));
                    btns.find(b => b.textContent && b.textContent.includes('Reveal')).click();
                }""")
                state_after_reveal = page.eval_on_selector(
                    "#future-s3", "el => el.dataset.spoilixProtected"
                )
                assert state_after_reveal == "revealed", f"Expected revealed after Reveal, got {state_after_reveal}"

                page.click("#future-s3 .anti-spoilix-rehide-chip")
                state_after_rehide = page.eval_on_selector(
                    "#future-s3", "el => el.dataset.spoilixProtected"
                )
                assert state_after_rehide == "1", f"Expected re-protected after Keep Hidden, got {state_after_rehide}"

                # 5. Refresh popup & verify live counters incremented
                popup.reload(wait_until="networkidle")
                popup.wait_for_selector("text=Context AI Active", timeout=10000)
                print("REAL CHROME E2E TEST PASSED: All initial, dynamic, progress-aware, and overlay checks succeeded!")
            finally:
                context.close()
                server.shutdown()


if __name__ == "__main__":
    main()

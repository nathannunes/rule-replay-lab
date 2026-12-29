"""Playwright smoke test for the built demo, including phone and reduced motion."""
from pathlib import Path
from threading import Thread
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import os

ROOT = Path(__file__).resolve().parent.parent
DOC = (ROOT / "demo.html").read_bytes()
ROUTE = "/projects/rule-replay-lab"

class TestServer(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != ROUTE:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(DOC)
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), TestServer) as server, sync_playwright() as p:
    Thread(target=server.serve_forever, daemon=True).start()
    origin=f"http://127.0.0.1:{server.server_port}"
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width, motion in [(320,"reduce"),(390,"no-preference"),(1440,"no-preference")]:
        page=browser.new_page(viewport={"width":width,"height":900},reduced_motion=motion)
        errors, requests=[],[]
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("request", lambda req: requests.append(req.url))
        page.goto(origin+ROUTE)
        expect(page.get_by_role("heading",level=1)).to_contain_text("Different answer.")
        expect(page.locator("#southRaw")).to_have_text("Predicate matches")
        expect(page.locator("#southSafe")).to_have_text("Predicate does not match")
        expect(page.locator("#scores")).to_contain_text("75 → 48")
        assert page.evaluate("innerWidth === document.documentElement.scrollWidth"), width
        page.get_by_role("button",name="Replay comparison").click()
        expect(page.locator(".stage-step[data-step='3']")).to_have_attribute("aria-current","step")
        expect(page.locator("#verdict")).to_contain_text("recovers the same verdict")
        scenario=page.get_by_label("Scenario")
        scenario.select_option("missing-date")
        expect(page.locator("#southSafe")).to_have_text("Insufficient evidence")
        page.get_by_text("Inspect synthetic input",exact=True).last.click()
        expect(page.locator("#southInput")).to_contain_text('2020-09')
        page.get_by_label("Fixture variant").select_option("2")
        scenario.select_option("date-format")
        expect(page.locator("#southInput")).to_contain_text('16/09/2020')
        expect(page.locator("#southSafe")).to_have_text("Predicate matches")
        if width==320:
            assert page.locator(".orbit").evaluate("e => getComputedStyle(e).animationName")=="none"
        assert not errors, errors
        assert requests==[origin+ROUTE], requests
        if width in (390,1440):
            out=ROOT/"previews"
            out.mkdir(exist_ok=True)
            page.screenshot(path=str(out/f"lab-{width}.png"),full_page=True)
        page.close()
    server.shutdown()

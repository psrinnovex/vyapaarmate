"""Opens every designed route in a real browser and checks it: loads without errors, every
internal link goes to a page that exists, no element is wider than the screen.

    python3 scripts/design/crawl.py [--base http://localhost:3100] [--width 390] [route ...]

Prints one line per problem and a summary; exits 1 if anything failed.
"""
import argparse, json, sys, pathlib
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from routes import ROUTES  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--base", default="http://localhost:3100")
ap.add_argument("--width", type=int, default=1366)
ap.add_argument("--links", action="store_true", help="also open every internal link found")
ap.add_argument("routes", nargs="*")
args = ap.parse_args()

routes = args.routes or sorted({r for r, _ in ROUTES.values()} - {"/not-found-preview", "/error-preview"})
problems, seen_links = [], set()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": args.width, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Same-origin files that fail to load (Vercel's own analytics script only exists on Vercel).
    page.on("response", lambda r: errors.append(f"HTTP {r.status} for {r.url}") if r.status >= 400 and r.url.startswith(args.base) and "/_vercel/" not in r.url and r.request.resource_type != "document" else None)
    for route in routes:
        errors.clear()
        try:
            resp = page.goto(args.base + route, wait_until="networkidle", timeout=60000)
        except Exception as e:  # noqa: BLE001
            problems.append(f"{route}: did not load ({e.__class__.__name__})")
            continue
        status = resp.status if resp else 0
        if status != 200:
            problems.append(f"{route}: HTTP {status}")
        for e in errors:
            if "Download the React DevTools" in e or "favicon" in e or "ERR_TUNNEL_CONNECTION_FAILED" in e or "Failed to load resource" in e or "_vercel/speed-insights" in e:
                continue
            problems.append(f"{route}: console: {e[:200]}")
        wide = page.evaluate("""() => {
            const w = document.documentElement.clientWidth; const out = [];
            for (const el of document.querySelectorAll('body *')) {
              const r = el.getBoundingClientRect();
              const scrolls = (n) => { for (let a = n.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
              if (r.width && r.right > w + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.sheet-panel, [aria-hidden]') && !scrolls(el)) out.push(el.tagName + '.' + (el.className && el.className.baseVal === undefined ? el.className : '') + ' ' + Math.round(r.right - w) + 'px');
              if (out.length > 3) break;
            }
            return out; }""")
        if wide:
            problems.append(f"{route}: wider than the screen: {wide[:3]}")
        links = page.evaluate("() => Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href'))")
        for href in links:
            if not href or href.startswith(("#", "mailto:", "tel:", "http://", "https://", "javascript:", "whatsapp:", "upi:")):
                continue
            seen_links.add(urlparse(urljoin(args.base + route, href)).path)
    if args.links:
        for path in sorted(seen_links - set(routes)):
            resp = page.goto(args.base + path, wait_until="domcontentloaded", timeout=60000)
            if not resp or resp.status != 200:
                problems.append(f"link target {path}: HTTP {resp.status if resp else 0}")
    browser.close()

for line in problems:
    print(line)
print(json.dumps({"routes": len(routes), "links": len(seen_links), "problems": len(problems)}))
sys.exit(1 if problems else 0)

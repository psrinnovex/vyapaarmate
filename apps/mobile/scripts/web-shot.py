"""Screenshots a screen of the app running on Expo web at phone size (390 x 844), to compare with
the board PNG from /home/claude/designs/preview.py --shots <board>.

  python3 scripts/web-shot.py http://localhost:8081/home /tmp/CA06.png [--wait 2500] [--full]

Prints the page's console errors. Needs `npx expo start --web` running (docs/native-build.md).
"""

import argparse
import asyncio


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("out")
    parser.add_argument("--wait", type=int, default=2500, help="ms to wait after the page settles")
    parser.add_argument("--full", action="store_true", help="the whole scroll height, not just the screen")
    args = parser.parse_args()
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        page = await browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        errors = []
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(args.url, wait_until="load", timeout=180_000)
        await page.wait_for_timeout(args.wait)
        await page.screenshot(path=args.out, full_page=args.full)
        await browser.close()
        for e in errors:
            print("console error:", e[:300])
        print("saved", args.out)


asyncio.run(main())

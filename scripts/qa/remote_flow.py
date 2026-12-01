"""
Two people on the real server (NEXT_PUBLIC_SYNC_MODE=remote, local seeded database):
a customer orders and pays by UPI, the shop's counter sees it live, confirms the money and moves
the order along, and the customer's screen follows. Then an admin signs in with password and an
authenticator code. Codes are read from the screen (development shows them).

  BASE=http://localhost:3100 ADMIN_PASSWORD=... ADMIN_TOTP=... python3 scripts/qa/remote_flow.py
"""
import base64, hashlib, hmac, os, re, struct, sys, time
from playwright.sync_api import sync_playwright

B = os.environ.get("BASE", "http://localhost:3100")
SHOTS = os.environ.get("SHOTS", "/tmp/qa")
os.makedirs(SHOTS, exist_ok=True)
errors = []


def totp(secret: str) -> str:
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF) % 1_000_000).zfill(6)


def watch(page, who):
    page.on("pageerror", lambda e: errors.append(f"{who} pageerror: {e}"))
    # Failed requests are reported by URL below; Vercel's own analytics only exists on Vercel.
    page.on("console", lambda m: errors.append(f"{who} {m.type}: {m.text}") if m.type == "error" and "TUNNEL" not in m.text and "speed-insights" not in m.text and not m.text.startswith("Failed to load resource") else None)
    page.on("response", lambda r: errors.append(f"{who} HTTP {r.status} {r.url}") if r.status >= 400 and r.url.startswith(B) and "/_vercel/" not in r.url else None)


def shot(page, name):
    page.screenshot(path=f"{SHOTS}/{name}.png")


def step(name, fn):
    print(f"- {name}", flush=True)
    fn()


with sync_playwright() as p:
    browser = p.chromium.launch()
    cust = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    watch(cust, "customer")
    biz = browser.new_context(viewport={"width": 1366, "height": 900}).new_page()
    watch(biz, "business")
    state = {}

    def order_and_verify():
        cust.goto(B + "/s/sri-sai-tiffins", wait_until="networkidle", timeout=300_000)
        cust.get_by_role("button", name="Add").first.click()
        cust.wait_for_selector("text=View cart", timeout=30_000)
        cust.wait_for_timeout(800)
        cust.goto(B + "/cart", wait_until="networkidle")
        cust.wait_for_selector("text=To pay", timeout=60_000)
        cust.get_by_text("Continue", exact=True).last.click()
        cust.wait_for_url("**/checkout", timeout=60_000)
        cust.get_by_label("Your name").fill("Ramesh Kumar")
        cust.get_by_label("Mobile number").fill("9000001001")
        cust.get_by_text("I am 18 or older").click()
        cust.get_by_role("button", name="Send code").click()
        cust.wait_for_url("**/checkout/verify", timeout=60_000)
        cust.wait_for_selector("text=Testing: your code is", timeout=30_000)
        code = re.search(r"Testing: your code is (\d{6})", cust.inner_text("body")).group(1)
        cust.locator(".otp-cell").first.click()
        cust.keyboard.type(code)
        cust.wait_for_url("**/checkout/pay", timeout=60_000)

    def pay_by_upi():
        cust.get_by_role("link", name="Pay with a UPI app").click()
        cust.wait_for_url(re.compile(r".*/checkout/waiting\?order=.*"), timeout=60_000)
        cust.wait_for_selector("text=Waiting for your UPI app", timeout=60_000)
        state["key"] = re.search(r"order=([^&]+)", cust.url).group(1)
        shot(cust, "1-customer-waiting")

    def business_signs_in():
        biz.goto(B + "/console", wait_until="networkidle", timeout=300_000)
        biz.wait_for_url("**/console/sign-in**", timeout=60_000)
        biz.get_by_text("Phone code").first.click()
        biz.get_by_label("Mobile number").fill("9000000101")
        biz.get_by_role("button", name="Send code").click()
        biz.wait_for_selector("text=Testing: your code is", timeout=30_000)
        code = re.search(r"Testing: your code is (\d{6})", biz.inner_text("body")).group(1)
        biz.locator(".otp-cell").first.click()
        biz.keyboard.type(code)
        biz.wait_for_url(re.compile(r".*/console$"), timeout=60_000)
        biz.wait_for_selector("text=Ramesh Kumar", timeout=60_000)
        shot(biz, "2-counter-sees-order")

    def business_confirms_money():
        biz.goto(B + "/console/money", wait_until="networkidle")
        row = biz.locator("div", has=biz.get_by_text("Ramesh", exact=False)).filter(has=biz.get_by_role("button", name="Received")).last
        row.get_by_role("button", name="Received").click()
        biz.wait_for_timeout(500)
        shot(biz, "3-money-received")

    def customer_moves_on():
        cust.wait_for_url(re.compile(r".*/o/.+/placed"), timeout=60_000)
        cust.wait_for_timeout(800)
        shot(cust, "4-customer-placed")

    def business_accepts():
        biz.goto(B + "/console", wait_until="networkidle")
        card = biz.locator("article, li, div").filter(has=biz.get_by_text("Ramesh Kumar")).filter(has=biz.get_by_role("button", name="Accept order")).last
        card.get_by_role("button", name="Accept order").click()
        biz.wait_for_timeout(800)
        shot(biz, "5-accepted")

    def customer_sees_accepted():
        cust.goto(B + f"/o/{state['key']}", wait_until="networkidle")
        cust.wait_for_selector("text=/accepted|preparing|Accepted|Preparing/", timeout=60_000)
        shot(cust, "6-customer-tracking")

    def business_adds_item_photo():
        biz.goto(B + "/console/menu", wait_until="networkidle")
        biz.get_by_text("Masala dosa").first.click()
        biz.wait_for_url("**/console/menu/item/**", timeout=60_000)
        photo = os.environ.get("PHOTO", "/tmp/qa/plate.jpg")
        biz.locator("input[type=file]").first.set_input_files(photo)
        biz.wait_for_function("() => !document.querySelector('[role=status]') || !/%|Finishing/.test(document.querySelector('[role=status]').textContent)", timeout=60_000)
        biz.wait_for_timeout(1500)
        shot(biz, "8-item-photo-uploaded")
        biz.get_by_role("button", name="Save").first.click()
        biz.wait_for_url(re.compile(r".*/console/menu$"), timeout=60_000)

    def customer_sees_item_photo():
        cust.goto(B + "/s/sri-sai-tiffins", wait_until="networkidle")
        cust.wait_for_selector("img[srcset*='/i/m_']", timeout=60_000)
        cust.wait_for_timeout(1200)
        shot(cust, "9-customer-sees-photo")

    def admin_signs_in():
        password = os.environ.get("ADMIN_PASSWORD")
        secret = os.environ.get("ADMIN_TOTP")
        if not password or not secret:
            print("  (skipped: set ADMIN_PASSWORD and ADMIN_TOTP)")
            return
        admin = browser.new_context(viewport={"width": 1366, "height": 900}).new_page()
        watch(admin, "admin")
        admin.goto(B + "/admin", wait_until="networkidle")
        admin.wait_for_url("**/admin/sign-in**", timeout=60_000)
        admin.locator("input[autocomplete=current-password]").fill(password)
        admin.get_by_role("button", name="Continue").click()
        admin.wait_for_url("**/admin/sign-in/code**", timeout=60_000)
        admin.locator(".otp-cell").first.click()
        admin.keyboard.type(totp(secret))
        admin.wait_for_url(re.compile(r".*/admin(\?.*)?$"), timeout=60_000)
        admin.wait_for_timeout(1500)
        shot(admin, "7-admin")

    for name, fn in [
        ("customer orders and verifies their phone", order_and_verify),
        ("customer pays by UPI and waits", pay_by_upi),
        ("business signs in with a code and sees the order live", business_signs_in),
        ("business confirms the UPI money", business_confirms_money),
        ("customer's screen moves on by itself", customer_moves_on),
        ("business accepts the order", business_accepts),
        ("customer sees it accepted", customer_sees_accepted),
        ("business adds a photo to an item", business_adds_item_photo),
        ("customer sees the photo on the menu", customer_sees_item_photo),
        ("admin signs in with password and authenticator", admin_signs_in),
    ]:
        try:
            step(name, fn)
        except Exception as error:
            shot(cust, "fail-customer")
            shot(biz, "fail-business")
            print(f"FAILED at: {name}\n{error}".split("Call log")[0])
            print("errors:", errors[:10])
            sys.exit(1)
    browser.close()
print("errors:", errors[:10])
print("remote flow: all steps passed" if not errors else "remote flow: passed with console errors")

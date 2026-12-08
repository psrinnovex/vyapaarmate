"""
Plans and payments on the real server with the test gateway (docs/billing.md), in a browser:
an owner on Growth moves up to Pro and pays, opens the GST invoice, cancels and keeps the plan,
connects the shop's own payment account; a customer pays an order online and the order shows
paid; the shop cancels it and the money goes back. Needs a local seeded database, the server
started with VM_ALLOW_TEST_PAYMENTS=true, and the job worker running (scripts/jobs/worker.ts).

  BASE=http://localhost:3100 python3 scripts/qa/billing_flow.py   (on a freshly seeded database)

The worker and the server need the same VM_SANDBOX_SECRET on a production build.
"""
import os, re, subprocess, time
from playwright.sync_api import sync_playwright

B = os.environ.get("BASE", "http://localhost:3100")
DB = os.environ.get("VM_DATABASE_URL", "postgres://vm:vm-local-only@localhost:5432/vyapaarmate")
SHOTS = os.environ.get("SHOTS", "/tmp/qa")
os.makedirs(SHOTS, exist_ok=True)
errors = []


def sql(q):
    return subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()


def watch(page, who):
    page.on("pageerror", lambda e: errors.append(f"{who} pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"{who} {m.type}: {m.text}") if m.type == "error" and "speed-insights" not in m.text and not m.text.startswith("Failed to load resource") else None)
    page.on("response", lambda r: errors.append(f"{who} HTTP {r.status} {r.url}") if r.status >= 500 and r.url.startswith(B) else None)


def shot(page, name):
    page.screenshot(path=f"{SHOTS}/billing-{name}.png")


def wait_for(check, what, seconds=40):
    end = time.time() + seconds
    while time.time() < end:
        value = check()
        if value:
            return value
        time.sleep(1)
    raise AssertionError(f"timed out: {what}")


def tap(page, name):
    """A link or a button with this name (plan pages use both)."""
    page.get_by_role("link", name=name).or_(page.get_by_role("button", name=name)).first.click()


def step(name, fn):
    print(f"- {name}", flush=True)
    fn()


with sync_playwright() as p:
    browser = p.chromium.launch()
    biz = browser.new_context(viewport={"width": 1366, "height": 900}).new_page()
    watch(biz, "business")
    cust = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    watch(cust, "customer")
    state = {}

    def owner_signs_in():
        biz.goto(B + "/console", wait_until="networkidle", timeout=300_000)
        biz.wait_for_url("**/console/sign-in**", timeout=60_000)
        biz.get_by_text("Phone code").first.click()
        biz.get_by_label("Mobile number").fill("9000000103")
        biz.get_by_role("button", name="Send code").click()
        biz.wait_for_selector("text=Testing: your code is", timeout=30_000)
        code = re.search(r"Testing: your code is (\d{6})", biz.inner_text("body")).group(1)
        biz.locator(".otp-cell").first.click()
        biz.keyboard.type(code)
        biz.wait_for_url(re.compile(r".*/console$"), timeout=60_000)

    def plan_shows_growth():
        biz.goto(B + "/console/settings/plan", wait_until="networkidle")
        biz.wait_for_selector("text=Payments are in test mode", timeout=60_000)
        assert "Growth" in biz.inner_text("body"), "the plan page names Growth"
        shot(biz, "1-growth")

    def move_up_to_pro():
        biz.goto(B + "/console/settings/plan/change", wait_until="networkidle")
        tap(biz, "Move to Pro")
        biz.wait_for_url(re.compile(r".*/join/pay\?.*plan=pro.*"), timeout=60_000)
        biz.wait_for_selector("text=GST 18%", timeout=60_000)
        body = biz.inner_text("body")
        assert "Unused Growth time" in body, "moving up takes off the days already paid"
        biz.get_by_text("Pay once by UPI").click()
        shot(biz, "2-quote")
        biz.get_by_role("button", name=re.compile(r"^Pay ₹")).click()
        biz.wait_for_url(re.compile(r".*/pay/bo_[a-f0-9]+$"), timeout=60_000)
        state["order"] = biz.url.rsplit("/", 1)[1]
        biz.get_by_role("button", name=re.compile(r"^Pay ₹")).click()
        biz.wait_for_selector("text=Payment received", timeout=60_000)
        shot(biz, "3a-received")
        biz.get_by_role("link", name="Continue").click()
        biz.wait_for_url("**/console/settings/plan", timeout=60_000)
        wait_for(lambda: sql(f"SELECT status FROM vm.billing_order WHERE id = '{state['order']}'") == "paid", "the order is paid")
        assert sql("SELECT plan FROM vm.subscription WHERE shop_id = 's_anna'") == "pro"
        biz.reload(wait_until="networkidle")
        biz.wait_for_selector("text=VMT/", timeout=60_000)
        shot(biz, "3-pro-paid")

    def invoice_opens():
        number = sql(f"SELECT number FROM vm.invoice WHERE billing_order_id = '{state['order']}'")
        assert number.startswith("VMT/"), number
        with biz.expect_popup() as popup:
            biz.get_by_text(number).first.click()
        page = popup.value
        page.wait_for_load_state("networkidle")
        text = page.inner_text("body")
        assert number in text and ("CGST" in text or "IGST" in text), "the invoice shows its number and GST"
        shot(page, "4-invoice")
        page.close()

    def cancel_and_keep():
        biz.goto(B + "/console/settings/plan/change", wait_until="networkidle")
        tap(biz, "Move to Free")
        biz.get_by_role("button", name=re.compile(r"^Cancel at the end of this")).click()
        wait_for(lambda: sql("SELECT cancel_at_end FROM vm.subscription WHERE shop_id = 's_anna'") == "t", "cancel is recorded")
        biz.goto(B + "/console/settings/plan", wait_until="networkidle")
        tap(biz, "Keep Pro")
        wait_for(lambda: sql("SELECT cancel_at_end FROM vm.subscription WHERE shop_id = 's_anna'") == "f", "the plan is kept")

    def connect_own_account():
        biz.goto(B + "/console/settings/bank", wait_until="networkidle")
        tap(biz, "Connect Cashfree")
        biz.wait_for_url("**/pay/connect/s_anna", timeout=60_000)
        shot(biz, "5-connect")
        biz.get_by_role("button", name=re.compile(r"^Approve")).click()
        biz.wait_for_url("**/console/settings/bank", timeout=60_000)
        wait_for(lambda: sql("SELECT status FROM vm.gateway_account WHERE shop_id = 's_anna'") == "active", "the account is active")
        biz.reload(wait_until="networkidle")
        biz.wait_for_selector("text=Disconnect", timeout=60_000)
        shot(biz, "6-connected")

    def customer_pays_online():
        cust.goto(B + "/s/annapurna-kirana", wait_until="networkidle", timeout=300_000)
        cust.get_by_role("button", name="Add").first.click()
        cust.wait_for_selector("text=View cart", timeout=30_000)
        cust.wait_for_timeout(800)
        cust.goto(B + "/cart", wait_until="networkidle")
        cust.wait_for_selector("text=To pay", timeout=60_000)
        cust.get_by_text("Continue", exact=True).last.click()
        cust.wait_for_url("**/checkout", timeout=60_000)
        cust.get_by_label("Your name").fill("Lakshmi Devi")
        cust.get_by_label("Mobile number").fill("9000001002")
        cust.get_by_text("I am 18 or older").click()
        cust.get_by_role("button", name="Send code").click()
        cust.wait_for_url("**/checkout/verify", timeout=60_000)
        cust.wait_for_selector("text=Testing: your code is", timeout=30_000)
        code = re.search(r"Testing: your code is (\d{6})", cust.inner_text("body")).group(1)
        cust.locator(".otp-cell").first.click()
        cust.keyboard.type(code)
        cust.wait_for_url("**/checkout/pay", timeout=60_000)
        cust.get_by_role("link", name="Pay with a UPI app").click()
        cust.wait_for_url(re.compile(r".*/checkout/waiting\?order=.*"), timeout=60_000)
        cust.get_by_role("button", name="Pay online").click()
        cust.wait_for_url(re.compile(r".*/pay/op_[a-f0-9]+$"), timeout=60_000)
        state["payment"] = cust.url.rsplit("/", 1)[1]
        shot(cust, "7-customer-gateway")
        cust.get_by_role("button", name=re.compile(r"^Pay ₹")).click()
        cust.wait_for_selector("text=Payment received", timeout=60_000)
        cust.get_by_role("link", name="Continue").click()
        wait_for(lambda: sql(f"SELECT status FROM vm.order_payment WHERE id = '{state['payment']}'") == "paid", "the order payment is paid")
        state["orderId"] = sql(f"SELECT order_id FROM vm.order_payment WHERE id = '{state['payment']}'")
        wait_for(lambda: sql(f"SELECT data->>'pay' FROM vm.row WHERE tbl = 'orders' AND id = '{state['orderId']}'") == "COMPLETED", "the order shows paid")
        cust.wait_for_url(re.compile(r".*/o/[^/?]+"), timeout=60_000)
        cust.wait_for_selector("text=paid online", timeout=60_000)
        shot(cust, "8-customer-paid")

    def shop_cancels_and_refunds():
        biz.goto(B + "/console", wait_until="networkidle")
        token = sql(f"SELECT data->>'token' FROM vm.row WHERE tbl = 'orders' AND id = '{state['orderId']}'")
        biz.goto(B + f"/console/orders/{state['orderId']}/cancel", wait_until="networkidle")
        biz.wait_for_selector("text=It goes back by itself", timeout=60_000)
        shot(biz, "9a-cancel-sheet")
        biz.get_by_role("button", name=re.compile(r"^Cancel and refund ₹")).click()
        wait_for(lambda: sql(f"SELECT data->>'status' FROM vm.row WHERE tbl = 'orders' AND id = '{state['orderId']}'") == "CANCELLED", f"order #{token} is cancelled")
        wait_for(lambda: sql(f"SELECT status FROM vm.order_payment WHERE id = '{state['payment']}'") == "refunded", "the money goes back", 90)
        wait_for(lambda: sql(f"SELECT data->>'pay' FROM vm.row WHERE tbl = 'orders' AND id = '{state['orderId']}'") == "REFUNDED", "the order shows refunded")
        shot(biz, "9b-refunded")

    for name, fn in [
        ("owner signs in", owner_signs_in),
        ("Plan and billing shows Growth", plan_shows_growth),
        ("moves up to Pro and pays on the test gateway", move_up_to_pro),
        ("the GST invoice opens", invoice_opens),
        ("cancels, then keeps Pro", cancel_and_keep),
        ("connects the shop's own payment account", connect_own_account),
        ("a customer pays an order online", customer_pays_online),
        ("the shop cancels it and the money goes back", shop_cancels_and_refunds),
    ]:
        step(name, fn)

    browser.close()

real = [e for e in errors if "favicon" not in e]
print("\n".join(real) if real else "no page errors")
print("billing flow: ok")

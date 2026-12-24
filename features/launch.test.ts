import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { test } from "node:test";
import { CLOSED_AREAS, cleanSource, closedOldApi, closedPage, guestKey, launchDay, openApi, preProblem, preRegisterFor, type PreRegistration } from "./launch";
import { legalText } from "./legal";

/** Every page and API route in app/, as the address it answers: route groups dropped, [id] as "x". */
function addresses(file: "page.tsx" | "route.ts") {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name === file) found.push(`/${path.split(sep).slice(1, -1).filter((part) => !part.startsWith("(")).map((part) => part.replace(/^\[+.*\]+$/, "x")).join("/")}`);
    }
  };
  walk("app");
  return found.sort();
}

/** What anyone can open before launch. A new page belongs here or in CLOSED_AREAS. */
const PUBLIC_PAGES = [
  "/", "/about", "/accessibility", "/ai", "/complaints", "/contact", "/cookies", "/delete-account", "/for/x", "/help", "/help/x", "/invited", "/legal", "/maintenance", "/map/pick", "/offline", "/partners", "/pre-register", "/pricing",
  "/privacy", "/refunds", "/seller-agreement", "/sync-lab", "/technology", "/terms",
  // The sign-in screens invited people come in by.
  "/checkout/verify", "/console/sign-in", "/join/verify", "/reset-password", "/reset-password/new", "/signin", "/signin/email"
];

test("every page is either public before launch or closed", () => {
  const open = addresses("page.tsx").filter((path) => !closedPage(path) && !path.startsWith("/admin"));
  assert.deepEqual(open, [...PUBLIC_PAGES].sort());
  assert.ok(closedPage("/join") && !closedPage("/join", new URLSearchParams("invited=1")));
  assert.ok(closedPage("/join/tax", new URLSearchParams("invited=1")), "only the first step opens from the invitation");
  assert.ok(closedPage("/signup"), "nobody makes an account before launch without an invitation");
  assert.ok(!closedPage("/pay/back"), "a bank sends its answer here");
  assert.ok(!closedPage("/sync-lab") && closedPage("/s/any-shop"));
});

test("the proxy watches every closed area", () => {
  const source = readFileSync("proxy.ts", "utf8");
  for (const area of CLOSED_AREAS) assert.ok(source.includes(`"${area}/:path*"`), area);
});

test("before launch the API answers only what the public pages, sign-in, callbacks and jobs need", () => {
  const v2 = addresses("route.ts").filter((path) => path.startsWith("/api/v2/"));
  assert.deepEqual(
    [...new Set(v2.filter(openApi).map((path) => path.split("/").slice(0, 4).join("/")))].sort(),
    ["account", "app", "auth", "billing", "geo", "i18n", "icon", "intake", "jobs", "launch", "media", "ops", "platform", "stats", "webhooks"].map((part) => `/api/v2/${part}`)
  );
  for (const path of ["/api/v2/shops", "/api/v2/sync/pull", "/api/v2/sync/push", "/api/v2/account", "/api/v2/account/businesses", "/api/v2/billing/subscribe", "/api/v2/media/upload", "/api/v2/mitra/ask", "/api/v2/payments/x", "/api/v2/admin/settings"]) assert.ok(!openApi(path), path);
  const old = addresses("route.ts").filter((path) => path.startsWith("/api/") && !path.startsWith("/api/v2/"));
  assert.ok(old.length > 50);
  for (const path of old.filter((path) => !closedOldApi(path))) assert.match(path, /^\/api\/(webhooks|jobs|account-deletion)\/|^\/api\/health$/);
});

test("people are sent to the choice that fits what they were after", () => {
  assert.equal(preRegisterFor("/console/orders"), "/pre-register?for=shop");
  assert.equal(preRegisterFor("/join"), "/pre-register?for=shop");
  assert.equal(preRegisterFor("/s/sri-sai-tiffins"), "/pre-register?for=customer");
});

test("a guest is a mobile number or an email, kept one way", () => {
  assert.equal(guestKey("+91 98765 43210"), "9876543210");
  assert.equal(guestKey(" Asha@Example.com "), "asha@example.com");
  for (const wrong of ["", "12345", "asha@", "1234567890"]) assert.equal(guestKey(wrong), null, wrong);
});

test("the form asks a customer nothing about a shop", () => {
  const form: PreRegistration = { kind: "customer", name: "Ravi", phone: "98450 11224", email: "", shopName: "", shopKind: "", town: "Guntur", pin: "522001" };
  for (const field of ["name", "phone", "email", "shopName", "shopKind", "town", "pin"] as const) assert.equal(preProblem(field, form), null, field);
  const shop = { ...form, kind: "shop" as const };
  assert.match(preProblem("shopName", shop) ?? "", /business name/);
  assert.match(preProblem("shopKind", shop) ?? "", /kind of business/);
  assert.match(preProblem("pin", { ...form, pin: "012345" }) ?? "", /PIN/);
});

test("sources are short words, and a past launch day is not shown", () => {
  assert.equal(cleanSource("poster"), "poster");
  for (const wrong of ["<script>", "", null, "x".repeat(40)]) assert.equal(cleanSource(wrong), null);
  const day = Date.parse("2027-01-26T00:00:00+05:30");
  assert.equal(launchDay(day, day - 1000), "26 January 2027");
  assert.equal(launchDay(day, day + 1000), null);
});

test("the terms and the privacy notice cover pre-registration", () => {
  const words = (doc: "terms" | "privacy") => JSON.stringify(legalText(doc).sections);
  assert.match(words("terms"), /not an account, an order or a contract/);
  assert.match(words("privacy"), /Pre-registrations: until you ask us to remove yours, and 12 months at most/);
});

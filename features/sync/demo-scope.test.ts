import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { accountNote, demoDocument, inDemoArea, isDemoPath, localKey, realPath, routeFor, SIGN_OUT_NOTE } from "./demo-scope";
import { demoAddresses, demoPlan } from "../../scripts/demo-routes.mjs";

const root = join(__dirname, "..", "..");

/** Every page address the site serves, with [param] segments as written */
function sitePages(dir = "app"): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (path === "app/api" || path === "app/(demo)") return [];
    if (statSync(join(root, path)).isDirectory()) return sitePages(path);
    if (name !== "page.tsx") return [];
    const address = `/${dir.slice("app".length)}`.split("/").filter((part) => part && !/^\(.*\)$/.test(part)).join("/");
    return [`/${address}`];
  });
}

const sample = (address: string) => address.replace(/\[[^\]]+\]/g, "x");

test("every demo copy matches its real page, and none is left over", () => {
  const plan = demoPlan();
  assert.deepEqual(plan.write.map(([path]) => path), []);
  assert.deepEqual(plan.stale, []);
  assert.ok(plan.count > 90);
});

test("links stay in the demo exactly for the pages it has a copy of", () => {
  const copied = new Set(demoAddresses());
  for (const address of sitePages()) {
    assert.equal(inDemoArea(sample(address)), copied.has(address), `${address} ${copied.has(address) ? "has a demo copy but links leave the demo" : "has no demo copy but links stay in the demo"}`);
  }
  for (const address of copied) assert.ok(sitePages().includes(address), `${address} copies no real page`);
});

test("pages that take payments, sign in, register or run the team console stay real only", () => {
  for (const path of ["/pay/x", "/invoice/x", "/reset-password", "/admin", "/join", "/maintenance", "/demo", "/pricing", "/", "/signin", "/signin/email", "/signup", "/console/sign-in", "/me/delete"]) assert.equal(inDemoArea(path), false, path);
  for (const path of ["/console/pin", "/console/more", "/me", "/me/settings", "/checkout/verify"]) assert.equal(inDemoArea(path), true, path);
});

test("on a demo page, sign-in, new account and register links show a note and stay put", () => {
  const notes = new Map([
    ["/signin", "No sign-in in the demo, you're already signed in as a sample customer"],
    ["/signin?add=phone", "No sign-in in the demo, you're already signed in as a sample customer"],
    ["/signin/email", "No sign-in in the demo, you're already signed in as a sample customer"],
    ["/reset-password/new?email=a%40b.in", "No sign-in in the demo, you're already signed in as a sample customer"],
    ["/signup", "No new accounts in the demo, you're already signed in as a sample customer"],
    ["/console/sign-in", "No sign-in in the demo, you're already signed in as the sample owner"],
    ["/demo/console/sign-in", "No sign-in in the demo, you're already signed in as the sample owner"],
    ["/join", "No shop registration in the demo, it runs on sample data only"],
    ["/join/verify", "No shop registration in the demo, it runs on sample data only"],
    ["/join/pay?plan=pro&from=plan", "No plan payments in the demo, it runs on sample data only"],
    ["/me/delete", "No account deletion in the demo, it runs on sample data only"]
  ]);
  for (const [href, note] of notes) assert.deepEqual(routeFor(href, true), { href, reload: false, note }, href);
  // Pages that only share the start of a name are not account pages
  for (const href of ["/signing", "/joined", "/me/deleted", "/console/sign-in-help"]) assert.equal(accountNote(href), null, href);
  // Every note is one sentence with no full stop or exclamation mark (docs/unslop.md)
  for (const note of [...notes.values(), SIGN_OUT_NOTE]) assert.match(note, /^[A-Z][^.!]*[a-z]$/, note);
});

test("on a real page, sign-in and register links open the real pages", () => {
  for (const href of ["/signin", "/signup", "/console/sign-in", "/join", "/join/pay?plan=pro", "/me/delete", "/reset-password"]) assert.deepEqual(routeFor(href, false), { href, reload: false }, href);
});

test("on a real page, links stay real and a demo link loads fresh", () => {
  assert.deepEqual(routeFor("/console/orders", false), { href: "/console/orders", reload: false });
  assert.deepEqual(routeFor("/demo", false), { href: "/demo", reload: false });
  assert.deepEqual(routeFor("/demo/console", false), { href: "/demo/console", reload: true });
  assert.deepEqual(routeFor("/demo/s/sri-sai-tiffins?item=dosa", false), { href: "/demo/s/sri-sai-tiffins?item=dosa", reload: true });
});

test("on a demo page, links stay in the demo and the rest of the site loads fresh", () => {
  assert.deepEqual(routeFor("/console/orders?tab=new#top", true), { href: "/demo/console/orders?tab=new#top", reload: false });
  assert.deepEqual(routeFor("/s/sri-sai-tiffins", true), { href: "/demo/s/sri-sai-tiffins", reload: false });
  assert.deepEqual(routeFor("/me", true), { href: "/demo/me", reload: false });
  assert.deepEqual(routeFor("/demo/console", true), { href: "/demo/console", reload: false });
  assert.deepEqual(routeFor("/demo", true), { href: "/demo", reload: false });
  assert.deepEqual(routeFor("/pricing", true), { href: "/pricing", reload: true });
  assert.deepEqual(routeFor("/pay/abc", true), { href: "/pay/abc", reload: true });
  assert.deepEqual(routeFor("/", true), { href: "/", reload: true });
  assert.deepEqual(routeFor("/shopsx", true), { href: "/shopsx", reload: true });
});

test("addresses on other sites and same-page links are left alone", () => {
  for (const inDemo of [true, false]) {
    for (const href of ["https://wa.me/919999999999", "//example.com/x", "#menu", "?page=2", "upi://pay?pa=x"]) assert.deepEqual(routeFor(href, inDemo), { href, reload: false });
  }
});

test("a demo address reads as the real page it copies", () => {
  assert.equal(realPath("/demo/console/orders"), "/console/orders");
  assert.equal(realPath("/console/orders"), "/console/orders");
  assert.equal(realPath("/demo"), "/demo");
  assert.equal(isDemoPath("/demo"), false);
  assert.equal(isDemoPath("/demonstration"), false);
  assert.equal(isDemoPath("/demo/me"), true);
});

test("outside a browser no page is a demo page, and storage keys stay as written", () => {
  assert.equal(demoDocument, false);
  assert.equal(localKey("vyapaarmate.customer.v1"), "vyapaarmate.customer.v1");
});

test("every browser storage key the console and shop pages use goes through localKey", () => {
  // Files the demo pages run whose storage is shared on purpose: the language, its kept words, the
  // device id (read only on demo pages) and the demo's own sample world.
  const shared = new Set(["features/i18n/store.ts", "features/i18n/watch.tsx", "features/sync/device.ts", "features/sync/hub.ts", "features/media/upload.ts", "features/sync/account.tsx"]);
  const files = (dir: string): string[] =>
    readdirSync(join(root, dir)).flatMap((name) => {
      const path = `${dir}/${name}`;
      if (statSync(join(root, path)).isDirectory()) return files(path);
      return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
    });
  const loose: string[] = [];
  for (const path of [...files("features"), ...files("screens/console"), ...files("screens/shop"), ...files("screens/join"), ...files("ui")]) {
    if (shared.has(path)) continue;
    const text = readFileSync(join(root, path), "utf8");
    if (/(localStorage|sessionStorage)\.(getItem|setItem|removeItem)/.test(text) && !text.includes("localKey(")) loose.push(path);
  }
  assert.deepEqual(loose, []);
});

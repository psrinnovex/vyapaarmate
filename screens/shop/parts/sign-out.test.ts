import { test } from "node:test";
import assert from "node:assert/strict";

// A real (not demo) page: the store reads where it runs when it loads, so the page is set up before the import
const saved = new Map<string, string>();
const session = new Map<string, string>();
Object.assign(globalThis, {
  window: { location: { pathname: "/me" }, addEventListener() {} },
  localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) },
  sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => void session.set(k, v), removeItem: (k: string) => void session.delete(k) }
});

test("signing out forgets the customer on this browser, and keeps the browser's own settings", async () => {
  const { forgetCustomer, getShopState, peekAfterSignIn, setAfterSignIn, setCart, setCheckout, setProfile } = await import("./store");
  setProfile({
    signedIn: true,
    name: "Asha Rao",
    phone: "9876543210",
    email: "asha@example.com",
    verified: "9876543210",
    saved: ["s_1"],
    mine: ["o_1"],
    consent: { s_1: { offers: true } },
    tickets: [{ id: "T-20001" } as never],
    ratings: { o_1: { stars: 5, tags: [], note: "", at: 1 } },
    settings: { updates: false, queue: true, reminders: true, language: "Telugu" },
    lastShop: "s_1"
  });
  setCheckout({ name: "Asha Rao", phone: "9876543210", address: "12 MG Road", note: "Ring twice" });
  setCart({ shopId: "s_1", lines: [{ itemId: "i_1", qty: 2 }] });
  setAfterSignIn("/checkout");

  forgetCustomer();

  const { profile, checkout, cart, verify } = getShopState();
  assert.equal(profile.signedIn, false);
  assert.deepEqual([profile.name, profile.phone, profile.email, profile.verified], ["", "", "", ""]);
  assert.deepEqual([profile.saved, profile.mine, profile.tickets], [[], [], []]);
  assert.deepEqual([profile.consent, profile.ratings], [{}, {}]);
  assert.deepEqual([checkout.name, checkout.phone, checkout.address, checkout.note], ["", "", "", ""]);
  assert.equal(verify, null);
  assert.equal(peekAfterSignIn(), null);
  // What belongs to the browser, not the person, stays
  assert.equal(profile.settings.language, "Telugu");
  assert.equal(profile.lastShop, "s_1");
  assert.equal(cart.lines.length, 1);
  // Nothing personal is left in storage either
  const stored = [...saved.values()].join(" ");
  for (const word of ["Asha", "9876543210", "asha@example.com", "MG Road", "T-20001"]) assert.ok(!stored.includes(word), word);
});

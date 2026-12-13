"use client";

/**
 * What this browser remembers for the customer: the cart, the checkout form, a code being
 * verified, and the account (saved shops, consent switches, tickets, ratings). Kept in
 * localStorage so it survives reloads and follows the customer between tabs. Orders themselves
 * live in the sync engine, not here.
 */
import { useSyncExternalStore } from "react";
import type { OrderType } from "@/features/sync/model";
import { requestCode } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { demoDocument, localKey } from "@/features/sync/demo-scope";
import type { CartLine } from "./data";

export interface Cart {
  shopId: string | null;
  lines: CartLine[];
  type: OrderType | null;
  /** Pickup later today (epoch ms), or null for now. */
  later: number | null;
  offerCode: string;
  /** Booking time for salons and clinics. */
  slot: number | null;
  /** Clinic walk-in queue instead of a time. */
  queue: boolean;
  /** Booking this one replaces (reschedule). */
  replaces: string | null;
}

export interface Checkout {
  name: string;
  phone: string;
  /** Where the code goes while phone codes are off (no WhatsApp yet). */
  email?: string;
  note: string;
  /** Delivery address, only for delivery orders. */
  address: string;
  updates: boolean;
  offers: boolean;
  adult: boolean;
  /** Order placed whose UPI payment did not go through; it waits at the counter. */
  held: string | null;
  failedAt: number | null;
  /** The last order placed here, so its page can explain if the shop refused it. */
  last: { key: string; shopId: string; lines: CartLine[] } | null;
}

export type Purpose = "checkout" | "signin" | "signup" | "delete";

export interface Verify {
  /** Where the code went: a phone number, or empty when it went to `email` (phone codes off). */
  phone: string;
  purpose: Purpose;
  code: string;
  sentAt: number;
  name?: string;
  email?: string;
  /** The code went to `email`, not to the phone. */
  byEmail?: boolean;
  /** With real sign-in: the server's id for the code, a test code (development only), or why sending failed. */
  otpId?: string;
  devCode?: string;
  error?: string;
}

export interface Ticket {
  id: string;
  subject: string;
  shop: string;
  detail: string;
  at: number;
}

export interface Profile {
  signedIn: boolean;
  name: string;
  phone: string;
  email: string;
  /** The number this browser proved with a code. */
  verified: string;
  saved: string[];
  mine: string[];
  consent: Record<string, { updates?: boolean; offers?: boolean }>;
  consentLog: { shop: string; what: string; on: boolean; at: number }[];
  settings: { updates: boolean; queue: boolean; reminders: boolean; language: string };
  requests: { at: number }[];
  tickets: Ticket[];
  ratings: Record<string, { stars: number; tags: string[]; note: string; at: number }>;
  lastShop: string | null;
}

export interface ShopState {
  loaded: boolean;
  cart: Cart;
  checkout: Checkout;
  verify: Verify | null;
  profile: Profile;
}

export const emptyCart: Cart = { shopId: null, lines: [], type: null, later: null, offerCode: "", slot: null, queue: false, replaces: null };

const emptyProfile: Profile = {
  signedIn: false,
  name: "",
  phone: "",
  email: "",
  verified: "",
  saved: [],
  mine: [],
  consent: {},
  consentLog: [],
  settings: { updates: true, queue: true, reminders: true, language: "English" },
  requests: [],
  tickets: [],
  ratings: {},
  lastShop: null
};

const initial: ShopState = {
  loaded: false,
  cart: emptyCart,
  checkout: { name: "", phone: "", note: "", address: "", updates: true, offers: false, adult: false, held: null, failedAt: null, last: null },
  verify: null,
  profile: emptyProfile
};

const KEY = localKey("vyapaarmate.customer.v1");
let state: ShopState = initial;
let started = false;
const listeners = new Set<() => void>();

/**
 * The demo has no sign-in: its visitor is always signed in as one of the sample customers
 * (features/sync/seed.ts), so ordering and the account pages work as for any signed-in customer.
 */
const DEMO_CUSTOMER = { name: "Priya Sharma", phone: "9000001002" };
const asDemo = (s: ShopState): ShopState =>
  demoDocument ? { ...s, profile: { ...s.profile, signedIn: true, name: s.profile.name || DEMO_CUSTOMER.name, phone: DEMO_CUSTOMER.phone, verified: DEMO_CUSTOMER.phone } } : s;

function read(): ShopState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return asDemo({ ...initial, loaded: true });
    const saved = JSON.parse(raw) as Partial<ShopState>;
    return asDemo({
      loaded: true,
      cart: { ...initial.cart, ...saved.cart },
      checkout: { ...initial.checkout, ...saved.checkout },
      verify: saved.verify ?? null,
      profile: { ...emptyProfile, ...saved.profile, settings: { ...emptyProfile.settings, ...saved.profile?.settings } }
    });
  } catch {
    return asDemo({ ...initial, loaded: true });
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  state = read();
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    state = read();
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => {
  start();
  return state;
};
const getServerSnapshot = () => initial;

/** The customer's local state. `loaded` is false on the server and during hydration. */
export function useShopState() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function getShopState() {
  start();
  return state;
}

/** Changes the local state and saves it. */
export function update(fn: (s: ShopState) => Partial<Omit<ShopState, "loaded">>) {
  start();
  state = asDemo({ ...state, ...fn(state) });
  try {
    const { loaded: _loaded, ...rest } = state;
    void _loaded;
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    // Private mode or full storage: the state still holds for this visit.
  }
  listeners.forEach((l) => l());
}

export const setCart = (patch: Partial<Cart> | ((c: Cart) => Partial<Cart>)) =>
  update((s) => ({ cart: { ...s.cart, ...(typeof patch === "function" ? patch(s.cart) : patch) } }));
export const setCheckout = (patch: Partial<Checkout>) => update((s) => ({ checkout: { ...s.checkout, ...patch } }));
export const setProfile = (patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) =>
  update((s) => ({ profile: { ...s.profile, ...(typeof patch === "function" ? patch(s.profile) : patch) } }));

/**
 * Signing out on this browser: forgets who the customer is and what they did here (name, phone,
 * email, saved shops, orders, consent, tickets, ratings, checkout details), so Back, another tab or
 * the next person on this phone sees none of it. The cart, settings and last shop stay with the browser.
 */
export function forgetCustomer() {
  takeAfterSignIn();
  update((s) => ({ verify: null, checkout: initial.checkout, profile: { ...emptyProfile, settings: s.profile.settings, lastShop: s.profile.lastShop } }));
}

/** Sets how many of an item are in the cart (0 removes it). Returns false if another shop's cart is in the way. */
export function setQty(shopId: string, itemId: string, qty: number, note?: string): boolean {
  const { cart } = getShopState();
  if (cart.shopId && cart.shopId !== shopId && cart.lines.length) return false;
  const lines = cart.shopId === shopId ? [...cart.lines] : [];
  const i = lines.findIndex((l) => l.itemId === itemId);
  const n = Math.max(0, Math.min(50, Math.round(qty)));
  if (n === 0) {
    if (i >= 0) lines.splice(i, 1);
  } else if (i >= 0) lines[i] = { ...lines[i], qty: n, ...(note !== undefined ? { note } : null) };
  else lines.push({ itemId, qty: n, ...(note ? { note } : null) });
  setCart(cart.shopId === shopId ? { lines } : { ...emptyCart, shopId, lines });
  return true;
}

export function startCart(shopId: string, lines: CartLine[] = [], extra: Partial<Cart> = {}) {
  setCart({ ...emptyCart, shopId, lines, ...extra });
}

export function clearCart() {
  setCart(emptyCart);
}

/** Sends a one-time code: by the server with real sign-in, or a demo code shown on screen. */
/** Where a code went: the phone, or the email address. */
export const codeTarget = (v: Verify) => (v.byEmail ? (v.email ?? "") : v.phone);

/** Sends a code to a phone number, or to an email address (`to` has an @) while phone codes are off. */
export function sendCode(to: string, purpose: Purpose, extra: Partial<Verify> = {}) {
  const byEmail = to.includes("@");
  const phone = byEmail ? "" : to;
  const where = byEmail ? { byEmail: true, email: to } : { byEmail: undefined };
  if (syncMode() === "remote") {
    update(() => ({ verify: { phone, purpose, code: "", sentAt: Date.now(), ...extra, ...where } }));
    requestCode(to, "customer")
      .then((sent) => update((s) => (s.verify && codeTarget(s.verify) === to ? { verify: { ...s.verify, otpId: sent.otpId, devCode: sent.devCode, error: undefined } } : {})))
      .catch((error: Error) => update((s) => (s.verify && codeTarget(s.verify) === to ? { verify: { ...s.verify, error: error.message } } : {})));
    return "";
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  update(() => ({ verify: { phone, purpose, code, sentAt: Date.now(), ...extra, ...where } }));
  return code;
}

// ---------- where to go after signing in ----------

const AFTER_KEY = localKey("vyapaarmate.after-sign-in");
const AFTER_MS = 30 * 60_000;

/** Remembers the page a guest was on (checkout), so signing in or creating an account comes back to it. */
export function setAfterSignIn(to: string) {
  try {
    sessionStorage.setItem(AFTER_KEY, JSON.stringify({ to, at: Date.now() }));
  } catch {
    // Private mode: signing in then goes to the shops page as usual.
  }
}

/** The page to return to, if one was set in this tab in the last 30 minutes. */
export function peekAfterSignIn(): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(AFTER_KEY) ?? "null") as { to?: unknown; at?: unknown } | null;
    const to = typeof saved?.to === "string" ? saved.to : "";
    const fresh = typeof saved?.at === "number" && Date.now() - saved.at < AFTER_MS;
    return fresh && to.startsWith("/") && !to.startsWith("//") ? to : null;
  } catch {
    return null;
  }
}

/** The page to return to after signing in, used once. */
export function takeAfterSignIn(): string | null {
  const to = peekAfterSignIn();
  try {
    sessionStorage.removeItem(AFTER_KEY);
  } catch {
    // Nothing kept, nothing to clear.
  }
  return to;
}

export function ticketId() {
  return `T-${Math.floor(20000 + Math.random() * 79999)}`;
}

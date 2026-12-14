import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { OrderType } from "@shared/sync/model";
import type { CartLine } from "./data";

/**
 * What this phone remembers for the customer, as the website's screens/shop/parts/store.ts does
 * in localStorage: the cart, the checkout form, a code being verified, and the profile (saved
 * orders placed here, the last shop opened). Kept in AsyncStorage so the
 * cart survives the app closing. Orders themselves live in the sync engine, not here; saved
 * shops, consent and settings are the account screens' (./profile.ts).
 */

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
  /** Order placed whose UPI payment did not go through (or is waiting for the shop); its id. */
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
  sentAt: number;
  name?: string;
  email?: string;
  /** The code went to `email`, not to the phone. */
  byEmail?: boolean;
  /** The server's id for the code ("demo" in the demo), a test code (development servers only), or why sending failed. */
  otpId?: string;
  devCode?: string;
  error?: string;
}

export interface Profile {
  /** Order ids placed on this phone. */
  mine: string[];
  /** The last shop page opened (W26 offline shows it). */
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
  mine: [],
  lastShop: null,
};

const emptyCheckout: Checkout = { name: "", phone: "", note: "", address: "", updates: true, offers: false, adult: false, held: null, failedAt: null, last: null };

const initial: ShopState = { loaded: false, cart: emptyCart, checkout: emptyCheckout, verify: null, profile: emptyProfile };

const KEY = "vm.customer.v1";
let state: ShopState = initial;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Reads a saved state, keeping defaults for anything missing (older saves, a damaged value). */
export function parseSaved(raw: string | null): ShopState {
  if (!raw) return { ...initial, loaded: true };
  try {
    const saved = JSON.parse(raw) as Partial<ShopState>;
    return {
      loaded: true,
      cart: { ...emptyCart, ...saved.cart, lines: Array.isArray(saved.cart?.lines) ? saved.cart.lines : [] },
      checkout: { ...emptyCheckout, ...saved.checkout },
      verify: saved.verify ?? null,
      profile: { ...emptyProfile, ...saved.profile },
    };
  } catch {
    return { ...initial, loaded: true };
  }
}

function start() {
  if (started) return;
  started = true;
  void AsyncStorage.getItem(KEY)
    .catch(() => null)
    .then((raw) => {
      const saved = parseSaved(raw);
      // Changes made before the saved state arrived win over it.
      state = state === initial ? saved : { ...saved, ...state, loaded: true };
      emit();
    });
}

/** The customer's phone state. `loaded` is false until AsyncStorage has answered. */
export function useShopState() {
  return useSyncExternalStore(
    (listener) => {
      start();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state,
  );
}

export function getShopState() {
  start();
  return state;
}

/** Changes the state and saves it. */
export function update(fn: (s: ShopState) => Partial<Omit<ShopState, "loaded">>) {
  start();
  state = { ...state, ...fn(state) };
  const { loaded: _loaded, ...rest } = state;
  void _loaded;
  void AsyncStorage.setItem(KEY, JSON.stringify(rest)).catch(() => undefined);
  emit();
}

export const setCart = (patch: Partial<Cart> | ((c: Cart) => Partial<Cart>)) => update((s) => ({ cart: { ...s.cart, ...(typeof patch === "function" ? patch(s.cart) : patch) } }));
export const setCheckout = (patch: Partial<Checkout>) => update((s) => ({ checkout: { ...s.checkout, ...patch } }));
export const setProfile = (patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) => update((s) => ({ profile: { ...s.profile, ...(typeof patch === "function" ? patch(s.profile) : patch) } }));

/** After signing out or deleting the account: the name, phone, email, address and orders of whoever used this phone go; the cart and the last shop stay */
export function forgetCustomer() {
  update((s) => ({ verify: null, checkout: emptyCheckout, profile: { ...emptyProfile, lastShop: s.profile.lastShop } }));
}

/** The cart's lines with `itemId` set to `qty` (0 removes it); at most 50 of one thing. */
export function withQty(lines: CartLine[], itemId: string, qty: number, note?: string): CartLine[] {
  const next = [...lines];
  const i = next.findIndex((l) => l.itemId === itemId);
  const n = Math.max(0, Math.min(50, Math.round(qty)));
  if (n === 0) {
    if (i >= 0) next.splice(i, 1);
  } else if (i >= 0) next[i] = { ...next[i], qty: n, ...(note !== undefined ? { note } : null) };
  else next.push({ itemId, qty: n, ...(note ? { note } : null) });
  return next;
}

/** Sets how many of an item are in the cart (0 removes it). False when another shop's cart is in the way. */
export function setQty(shopId: string, itemId: string, qty: number, note?: string): boolean {
  const { cart } = getShopState();
  if (cart.shopId && cart.shopId !== shopId && cart.lines.length) return false;
  const lines = withQty(cart.shopId === shopId ? cart.lines : [], itemId, qty, note);
  setCart(cart.shopId === shopId ? { lines } : { ...emptyCart, shopId, lines });
  return true;
}

export function startCart(shopId: string, lines: CartLine[] = [], extra: Partial<Cart> = {}) {
  setCart({ ...emptyCart, shopId, lines, ...extra });
}

export function clearCart() {
  setCart(emptyCart);
}

"use client";

import { useRouter } from "@/ui/link";
import { notFound } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { useClient, useSnapshot } from "@/features/sync/react";
import { deviceClient, ownerKey, syncMode } from "@/features/sync/runtime";
import type { SyncClient } from "@/features/sync/client";
import type { Scope } from "@/features/sync/remote";
import { useAccount, useFollow } from "@/features/sync/account";
import { cleanPhone, emptyWorld, type Order, type PayMethod, type Shop, type World } from "@/features/sync/model";
import { toast } from "@/ui/vm";
import { cartType, orderByKey, seedCatalog, shopBySlug } from "./data";
import { clearCart, getShopState, setAfterSignIn, setCheckout, setProfile, useShopState, type Cart } from "./store";

const EMPTY = emptyWorld();

/**
 * The live world once the sync engine has loaded; until then the seed's shops and menus (demo)
 * or nothing (real data). With real data, `scope` says what this screen needs loaded.
 */
export function useCatalog(scope?: Scope): { ready: boolean; world: World } {
  const snap = useSnapshot();
  // By default: every shop's card, the customer's orders, and the menu of the shop in the cart.
  const cartShop = useShopState().cart.shopId;
  const followed = useFollow(scope ?? { directory: true, mine: true, shops: cartShop ? [cartShop] : [] });
  if (snap.ready && followed) return { ready: true, world: snap.world };
  return { ready: false, world: syncMode() === "remote" ? EMPTY : seedCatalog() };
}

/** Calls notFound() once the data has loaded and the thing is still missing. */
export function useFound<T>(ready: boolean, value: T | null | undefined): T | null {
  if (ready && !value) notFound();
  return value ?? null;
}

export function useShop(slug: string) {
  const { ready, world } = useCatalog({ slugs: [slug], mine: true });
  const shop = useFound(ready, shopBySlug(world, slug));
  return { ready, world, shop };
}

export function useOrder(key: string) {
  const snap = useSnapshot();
  const local = useShopState();
  // A tracking link (public token) opens its order for anyone holding it; ids need the owner signed in.
  const followed = useFollow(key.startsWith("o_") ? { mine: true } : { mine: true, tokens: [key] });
  const ready = snap.ready && followed;
  const order = ready ? orderByKey(snap.world, key) : null;
  // A just-placed order the shop refused disappears; its page explains instead of a 404.
  const refused = ready && local.loaded && !order && local.checkout.last?.key === key;
  if (ready && local.loaded && !order && !refused) notFound();
  const shop = order ? snap.world.shops[order.shopId] ?? null : null;
  return { ready: ready && local.loaded, world: snap.world, order, shop, refused, status: snap.status };
}

/**
 * Whether a customer is signed in: the server's account with real data, the saved profile in the
 * demo. null while that is still loading, so a screen waits instead of sending someone to sign in.
 */
export function useSignedIn(): boolean | null {
  const { loaded: shopLoaded, profile } = useShopState();
  const { loaded, account } = useAccount();
  if (syncMode() === "remote") return loaded ? Boolean(account) : null;
  return shopLoaded ? profile.signedIn : null;
}

/**
 * Placing an order needs an account: a guest is sent to sign in (or create an account from there)
 * and comes back to `to` afterwards. True while the screen should wait instead of showing itself.
 */
export function useSignInFirst(active: boolean, to: string) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const away = active && signedIn === false;
  useEffect(() => {
    if (!away) return;
    setAfterSignIn(to);
    router.replace("/signin", { transitionTypes: ["nav-forward"] });
  }, [away, to, router]);
  return active && signedIn !== true;
}

/** The phone this browser is known by: proven with a code, or typed at checkout. */
export function myPhone() {
  const { profile, checkout } = getShopState();
  return profile.verified || (profile.signedIn ? profile.phone : "") || cleanPhone(checkout.phone);
}

/** Orders and bookings that belong to this customer, newest first. */
export function useMine() {
  const snap = useSnapshot();
  const followed = useFollow({ mine: true });
  const { profile, loaded } = useShopState();
  const { account } = useAccount();
  const phone = profile.signedIn ? profile.verified || profile.phone : "";
  // Someone signed in with an email code finds their orders by the account, not a phone.
  const accountId = profile.signedIn ? (account?.id ?? "") : "";
  const mine = profile.mine;
  const orders = useMemo(() => {
    const ids = new Set(mine);
    return Object.values(snap.world.orders)
      .filter((o) => ids.has(o.id) || (phone && o.phone === phone) || (accountId && o.account === accountId))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [snap.world.orders, mine, phone, accountId]);
  return { ready: snap.ready && loaded && followed, world: snap.world, orders };
}

/**
 * Keeps this browser's customer profile in step with the server's sign-in (real data only):
 * signed out elsewhere means signed out here; a verified phone is remembered.
 */
export function CustomerAccountSync() {
  const { loaded, account } = useAccount();
  const remote = syncMode() === "remote";
  const state = useShopState();
  useEffect(() => {
    if (!remote || !loaded || !state.loaded) return;
    const p = state.profile;
    if (!account && p.signedIn) setProfile({ signedIn: false });
    if (account && (!p.signedIn || (account.phone && p.verified !== account.phone))) {
      setProfile((old) => ({ signedIn: true, name: old.name || account.name, phone: account.phone ?? old.phone, verified: account.phone ?? old.verified, email: account.email ?? old.email }));
    }
  }, [remote, loaded, account, state.loaded, state.profile]);
  return null;
}

/** Shows the sync engine's refusals ("Masala dosa just sold out") as toasts. */
export function SyncNotices() {
  const client = useClient();
  const snap = useSnapshot();
  const shown = useRef(new Set<string>());
  useEffect(() => {
    for (const notice of snap.notices) {
      if (shown.current.has(notice.id)) continue;
      shown.current.add(notice.id);
      toast(notice.text, { tone: notice.tone === "error" ? "bad" : notice.tone === "success" ? "ok" : "info", ms: 5000 });
      client.dismiss(notice.id);
    }
  }, [snap.notices, client]);
  return null;
}

/**
 * The shop's own device client in this browser.
 *
 * Demo stand-in: the sync model lets only the shop cancel an order (`order.status` needs the
 * owner), so a customer's cancel request is sent through the shop's device until the model has a
 * customer cancel mutation. The rules (only while the shop hasn't accepted) are checked here.
 */
function shopDevice(shopId: string): Promise<SyncClient> {
  const client = deviceClient(ownerKey(shopId));
  client.start();
  if (client.getSnapshot().ready) return Promise.resolve(client);
  return new Promise((resolve) => {
    const off = client.subscribe(() => {
      if (client.getSnapshot().ready) {
        off();
        resolve(client);
      }
    });
  });
}

export async function cancelByCustomer(order: Order, reason: string, booking = false) {
  // Orders: only until the shop accepts (it is being made after that). Bookings: also once confirmed
  // (the page checks the two-hour rule).
  if (order.status !== "NEW" && !(booking && order.status === "ACCEPTED")) return { ok: false as const, error: "The shop has already accepted this order. Call them to change it." };
  // With real sign-in the customer cancels as themselves; the server checks it is their order.
  if (syncMode() === "remote") return deviceClient("customer").mutate("order.cancel", { orderId: order.id, reason });
  const client = await shopDevice(order.shopId);
  return client.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: `Cancelled by customer: ${reason}` });
}

/** Places the cart as an order (or booking) and, for UPI, records the simulated payment. */
export function placeOrder(client: SyncClient, shop: Shop, cart: Cart, method: PayMethod, paid: boolean): { ok: true; key: string; id: string } | { ok: false; error: string } {
  const { checkout } = getShopState();
  const notes = cart.lines.filter((l) => l.note?.trim()).map((l) => `${client.getSnapshot().world.items[l.itemId]?.name ?? "Item"}: ${l.note?.trim()}`);
  const type = cartType(shop, cart.type);
  const address = type === "DELIVERY" && checkout.address.trim() ? `Deliver to: ${checkout.address.trim()}` : "";
  const note = [address, checkout.note.trim(), ...notes].filter(Boolean).join(". ");
  const result = client.mutate("order.place", {
    shopId: shop.id,
    customer: { name: checkout.name.trim(), phone: cleanPhone(checkout.phone), updates: checkout.updates, offers: checkout.offers },
    type,
    lines: cart.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
    note,
    slot: cart.queue ? null : (cart.slot ?? cart.later),
    offerCode: cart.offerCode || undefined,
    method
  });
  if (!result.ok) return result;
  const id = `o_${result.id}`;
  const order = client.getSnapshot().world.orders[id];
  const key = order?.publicToken ?? id;
  if (paid) void recordAtShop(shop.id, id);
  setProfile((p) => ({ mine: [...p.mine.filter((m) => m !== id), id].slice(-60) }));
  setCheckout({ last: { key, shopId: shop.id, lines: cart.lines } });
  const replaces = cart.replaces ? client.getSnapshot().world.orders[cart.replaces] : null;
  if (replaces) void cancelByCustomer(replaces, "moved to a new time", true);
  clearCart();
  return { ok: true, key, id };
}

/** Where a placed order or booking is followed: placed screen, booking page, or the clinic queue. */
export function doneHref(shop: Shop, key: string, queue: boolean) {
  if (shop.kind === "salon" || shop.kind === "clinic") return queue ? `/s/${shop.slug}/queue` : `/booking/${key}`;
  return `/o/${key}/placed`;
}

/**
 * Demo only: the simulated UPI payment arrives at the shop, which records it (customers can't mark
 * their own orders paid). Waits for the order to reach the shop's device first.
 */
async function recordAtShop(shopId: string, orderId: string) {
  const shop = await shopDevice(shopId);
  const has = () => Boolean(shop.getSnapshot().world.orders[orderId]);
  if (!has()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => (off(), resolve()), 10_000);
      const off = shop.subscribe(() => {
        if (!has()) return;
        clearTimeout(timer);
        off();
        resolve();
      });
    });
  }
  const order = shop.getSnapshot().world.orders[orderId];
  if (order && order.pay === "PENDING") return shop.mutate("payment.record", { orderId, method: "UPI" });
  return { ok: false as const, error: "That order is not waiting for payment." };
}

/**
 * The customer says they paid the shop's UPI ID, with the 12-digit UPI reference when they have it.
 * The money went straight to the shop, so the shop checks its UPI app and taps Received; the order
 * page shows each step live. In the demo the simulated payment arrives instead.
 */
export function claimPaid(client: SyncClient, orderId: string, ref: string) {
  if (syncMode() !== "remote") return payHeld(client, orderId);
  const r = deviceClient("customer").mutate("payment.claim", { orderId, ...(ref ? { ref } : {}) });
  if (!r.ok) return r;
  setCheckout({ held: null, failedAt: null });
  return { ok: true as const, id: orderId };
}

/** Pays an order already at the shop: in the demo the simulated payment arrives; with real money the shop confirms it. */
export function payHeld(client: SyncClient, orderId: string) {
  void client;
  if (syncMode() !== "remote") void recordAtShop(client.getSnapshot().world.orders[orderId]?.shopId ?? "", orderId);
  setCheckout({ held: null, failedAt: null });
  return { ok: true as const, id: orderId };
}

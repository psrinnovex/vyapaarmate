"use client";

import { notFound } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { useClient, useSnapshot } from "@/features/sync/react";
import { deviceClient, ownerKey } from "@/features/sync/runtime";
import type { SyncClient } from "@/features/sync/client";
import { cleanPhone, type Order, type PayMethod, type Shop, type World } from "@/features/sync/model";
import { toast } from "@/ui/vm";
import { orderByKey, seedCatalog, shopBySlug } from "./data";
import { clearCart, getShopState, setCheckout, setProfile, useShopState, type Cart } from "./store";

/** The live world once the sync engine has loaded; until then the seed's shops and menus. */
export function useCatalog(): { ready: boolean; world: World } {
  const snap = useSnapshot();
  return snap.ready ? { ready: true, world: snap.world } : { ready: false, world: seedCatalog() };
}

/** Calls notFound() once the data has loaded and the thing is still missing. */
export function useFound<T>(ready: boolean, value: T | null | undefined): T | null {
  if (ready && !value) notFound();
  return value ?? null;
}

export function useShop(slug: string) {
  const { ready, world } = useCatalog();
  const shop = useFound(ready, shopBySlug(world, slug));
  return { ready, world, shop };
}

export function useOrder(key: string) {
  const snap = useSnapshot();
  const local = useShopState();
  const order = snap.ready ? orderByKey(snap.world, key) : null;
  // A just-placed order the shop refused disappears; its page explains instead of a 404.
  const refused = snap.ready && local.loaded && !order && local.checkout.last?.key === key;
  if (snap.ready && local.loaded && !order && !refused) notFound();
  const shop = order ? snap.world.shops[order.shopId] ?? null : null;
  return { ready: snap.ready && local.loaded, world: snap.world, order, shop, refused, status: snap.status };
}

/** The phone this browser is known by: proven with a code, or typed at checkout. */
export function myPhone() {
  const { profile, checkout } = getShopState();
  return profile.verified || (profile.signedIn ? profile.phone : "") || cleanPhone(checkout.phone);
}

/** Orders and bookings that belong to this customer, newest first. */
export function useMine() {
  const snap = useSnapshot();
  const { profile, loaded } = useShopState();
  const phone = profile.signedIn ? profile.verified || profile.phone : "";
  const mine = profile.mine;
  const orders = useMemo(() => {
    const ids = new Set(mine);
    return Object.values(snap.world.orders)
      .filter((o) => ids.has(o.id) || (phone && o.phone === phone))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [snap.world.orders, mine, phone]);
  return { ready: snap.ready && loaded, world: snap.world, orders };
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
  // Orders: only until the shop accepts. Bookings: also once confirmed (the page checks the two-hour rule).
  if (order.status !== "NEW" && !(booking && order.status === "ACCEPTED")) return { ok: false as const, error: "The shop has already accepted this order. Call them to change it." };
  const client = await shopDevice(order.shopId);
  return client.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: `Cancelled by customer: ${reason}` });
}

/** Places the cart as an order (or booking) and, for UPI, records the simulated payment. */
export function placeOrder(client: SyncClient, shop: Shop, cart: Cart, method: PayMethod, paid: boolean): { ok: true; key: string; id: string } | { ok: false; error: string } {
  const { checkout } = getShopState();
  const notes = cart.lines.filter((l) => l.note?.trim()).map((l) => `${client.getSnapshot().world.items[l.itemId]?.name ?? "Item"}: ${l.note?.trim()}`);
  const type = cart.type ?? (shop.kind === "salon" || shop.kind === "clinic" ? "SERVICE_AT_LOCATION" : "PICKUP");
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
  if (paid) client.mutate("payment.record", { orderId: id, method: "UPI" });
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

/** Records the simulated UPI payment for an order already at the shop. */
export function payHeld(client: SyncClient, orderId: string) {
  const result = client.mutate("payment.record", { orderId, method: "UPI" });
  if (result.ok) setCheckout({ held: null, failedAt: null });
  return result;
}

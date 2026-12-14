import { useMemo } from "react";
import { cleanPhone, type Order, type OrderStatus, type Shop } from "@shared/sync/model";
import { toast } from "@/ui";
import { useAccount, useFollow, useSnapshot, useSyncEvents } from "@/sync";
import { cartType, orderByKey, quote, shopBySlug } from "./data";
import { useShopState } from "./store";
import { stepWord } from "./words";

/** A shop by its link name, loaded and followed live. `missing` once loaded and still not there. */
export function useShop(slug: string) {
  const snap = useSnapshot();
  const followed = useFollow({ slugs: [slug], mine: true });
  const ready = snap.ready && followed;
  const shop = shopBySlug(snap.world, slug);
  return { ready, world: snap.world, shop, missing: ready && !shop, status: snap.status };
}

/**
 * An order by its tracking key (public token) or id, followed live. A just-placed order the shop
 * refused disappears; `refused` says so, so its page can explain instead of "not found".
 */
export function useOrder(key: string) {
  const snap = useSnapshot();
  const local = useShopState();
  const followed = useFollow(key.startsWith("o_") ? { mine: true } : { mine: true, tokens: [key] });
  const ready = snap.ready && followed && local.loaded;
  const order = snap.ready ? orderByKey(snap.world, key) : null;
  const refused = ready && !order && local.checkout.last?.key === key;
  const shop = order ? (snap.world.shops[order.shopId] ?? null) : null;
  return { ready, world: snap.world, order, shop, refused, missing: ready && !order && !refused, status: snap.status };
}

/** The phone this customer is known by: signed in, or typed at checkout. */
export function useMyPhone() {
  const { account } = useAccount();
  const { checkout } = useShopState();
  return account?.phone ?? (cleanPhone(checkout.phone) || null);
}

/** This customer's orders and bookings, newest first: placed on this phone or on their signed-in number. */
export function useMyOrders() {
  const snap = useSnapshot();
  const followed = useFollow({ mine: true });
  const { account } = useAccount();
  const { profile, loaded } = useShopState();
  const phone = account?.phone ?? null;
  // Someone signed in with an email code finds their orders by the account, not a phone.
  const accountId = account?.id ?? null;
  const orders = useMemo(() => {
    const ids = new Set(profile.mine);
    return Object.values(snap.world.orders)
      .filter((o) => ids.has(o.id) || (phone && o.phone === phone) || (accountId && o.account === accountId))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [snap.world.orders, profile.mine, phone, accountId]);
  return { ready: snap.ready && loaded && followed, world: snap.world, orders };
}

/**
 * The cart's shop, priced; or an order waiting to be paid (by its key, or the one held after a
 * failed payment). Loads the cart's menu and the order with real data.
 */
export function useTarget(orderParam?: string) {
  const snap = useSnapshot();
  const state = useShopState();
  const world = snap.world;
  const followed = useFollow({ mine: true, shops: state.cart.shopId ? [state.cart.shopId] : [], tokens: orderParam && !orderParam.startsWith("o_") ? [orderParam] : [] });
  const ready = snap.ready && state.loaded && followed;
  const heldKey = orderParam ?? state.checkout.held ?? "";
  const found = heldKey ? orderByKey(world, heldKey) : null;
  const order = found && found.pay === "PENDING" && found.status !== "CANCELLED" ? found : null;
  const shop = (order ? world.shops[order.shopId] : state.cart.shopId ? world.shops[state.cart.shopId] : null) ?? null;
  const cart = state.cart;
  const q = shop && !order && cart.shopId === shop.id && cart.lines.length ? quote(world, shop, cart.lines, cartType(shop, cart.type), cart.offerCode, cleanPhone(state.checkout.phone)) : null;
  return { ready, world, shop, order, found, q, cart, checkout: state.checkout, profile: state.profile, verify: state.verify };
}

/** Toasts the shop's moves on this order as they arrive from the counter (and buzzes for the good ones). */
export function useOrderToasts(order: Order | null, shop: Shop | null) {
  useSyncEvents(
    (event, own) => {
      if (own || !order || !shop) return;
      if (!event.changes.some((c) => c.table === "orders" && c.id === order.id)) return;
      if (event.kind === "payment.received") toast(`${shop.name} confirmed your payment`, { tone: "ok" });
      else if (event.kind.startsWith("order.") && event.kind !== "order.placed" && event.kind !== "order.rated") {
        const status = event.kind.slice(6).toUpperCase() as OrderStatus;
        if (status === "CANCELLED") toast(`${shop.name} cancelled order #${order.token}`, { tone: "bad" });
        else if (stepWord(shop.kind, status, order.type)) toast(`${shop.name}: ${stepWord(shop.kind, status, order.type)}`, { tone: "ok" });
      }
    },
    [order?.id, shop?.id],
  );
}

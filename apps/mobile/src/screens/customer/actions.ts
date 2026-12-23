import { SyncClient } from "@shared/sync/client";
import { demoNet } from "@shared/sync/hub";
import { cleanPhone, isService, type Order, type PayMethod, type Shop } from "@shared/sync/model";
import { requestCode, SYNC_MODE } from "@/sync";
import { routes } from "@/routes";
import { canCancel, cartType } from "./data";
import { clearCart, getShopState, setCheckout, setProfile, update, type Cart, type Purpose, type Verify } from "./store";

/**
 * What the customer screens do, as the website's screens/shop/parts/hooks.tsx does it: place the
 * cart as an order, cancel one, send a sign-in code. Real data goes through this phone's sync
 * client; the demo stands in for the shop where the rules need the shop to act.
 */

const demo = () => SYNC_MODE === "demo";

/** Where a code went: the phone, or the email address. */
export const codeTarget = (v: Verify) => (v.byEmail ? (v.email ?? "") : v.phone);

/**
 * Sends a one-time code to the phone (on WhatsApp with real sign-in; in the demo any 6 digits work),
 * or to an email address (`to` has an @) while phone codes are off.
 */
export function sendCode(to: string, purpose: Purpose, extra: Partial<Verify> = {}) {
  const where = to.includes("@") ? { phone: "", email: to, byEmail: true } : { phone: to, byEmail: undefined };
  update(() => ({ verify: { purpose, sentAt: Date.now(), ...extra, ...where } }));
  requestCode(to, "customer")
    .then((sent) => update((s) => (s.verify && codeTarget(s.verify) === to ? { verify: { ...s.verify, otpId: sent.otpId, devCode: sent.devCode, error: undefined } } : {})))
    .catch((error: Error) => update((s) => (s.verify && codeTarget(s.verify) === to ? { verify: { ...s.verify, error: error.message } } : {})));
}

/** Where a placed order or booking is followed: placed screen, booking page, or the clinic queue. */
export function doneHref(shop: Shop, key: string, queue: boolean) {
  if (isService(shop.kind)) return queue ? routes.customer.queue(shop.slug) : routes.customer.booking(key);
  return routes.customer.placed(key);
}

/** Places the cart as an order (or booking). Returns the new order's id and tracking key. */
export function placeOrder(client: SyncClient, shop: Shop, cart: Cart, method: PayMethod, paid: boolean): { ok: true; key: string; id: string } | { ok: false; error: string } {
  const { checkout } = getShopState();
  const world = client.getSnapshot().world;
  const notes = cart.lines.filter((l) => l.note?.trim()).map((l) => `${world.items[l.itemId]?.name ?? "Item"}: ${l.note?.trim()}`);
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
    method,
  });
  if (!result.ok) return result;
  const id = `o_${result.id}`;
  const order = client.getSnapshot().world.orders[id];
  const key = order?.publicToken ?? id;
  if (paid && demo()) void recordAtShop(shop.id, id);
  setProfile((p) => ({ mine: [...p.mine.filter((m) => m !== id), id].slice(-60) }));
  setCheckout({ last: { key, shopId: shop.id, lines: cart.lines } });
  const replaces = cart.replaces ? client.getSnapshot().world.orders[cart.replaces] : null;
  if (replaces) void cancelByCustomer(client, replaces, "moved to a new time", true, Date.now());
  clearCart();
  return { ok: true, key, id };
}

/**
 * The customer cancels: an order until the shop accepts it, a booking until two hours before.
 * With real sign-in the server checks it is their order (`order.cancel`). The demo has no proven
 * phone, so the demo shop cancels it for them, as the website's demo does.
 */
export async function cancelByCustomer(client: SyncClient, order: Order, reason: string, booking: boolean, now: number) {
  if (!canCancel(order, booking, now)) {
    return { ok: false as const, error: booking ? "This booking is less than two hours away. Call the shop to change it." : "The shop has already accepted this order. Call them to change it." };
  }
  if (!demo()) return client.mutate("order.cancel", { orderId: order.id, reason });
  const shop = await shopDevice(order.shopId);
  return shop.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: `Cancelled by customer: ${reason}` });
}

/** Pays an order already at the shop: in the demo the simulated payment arrives; with real money the shop confirms it. */
export function payHeld(orderId: string, shopId: string) {
  if (demo()) void recordAtShop(shopId, orderId);
  setCheckout({ held: null, failedAt: null });
}

// ---------- Demo only: the shop's own device ----------

const shops = new Map<string, Promise<SyncClient>>();

/** The demo shop's device on this phone (the in-memory demo server), started once per shop. */
function shopDevice(shopId: string): Promise<SyncClient> {
  let ready = shops.get(shopId);
  if (!ready) {
    const client = new SyncClient({ link: demoNet(), actor: { role: "owner", shopId, device: `shop-${shopId}` } });
    client.start();
    ready = client.getSnapshot().ready
      ? Promise.resolve(client)
      : new Promise<SyncClient>((resolve) => {
          const off = client.subscribe(() => {
            if (!client.getSnapshot().ready) return;
            off();
            resolve(client);
          });
        });
    shops.set(shopId, ready);
  }
  return ready;
}

/** Demo only: the simulated UPI payment reaches the shop, which records it (customers can't mark their own orders paid). */
async function recordAtShop(shopId: string, orderId: string) {
  const shop = await shopDevice(shopId);
  const has = () => Boolean(shop.getSnapshot().world.orders[orderId]);
  if (!has()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        off();
        resolve();
      }, 10_000);
      const off = shop.subscribe(() => {
        if (!has()) return;
        clearTimeout(timer);
        off();
        resolve();
      });
    });
  }
  const order = shop.getSnapshot().world.orders[orderId];
  if (order && order.pay === "PENDING") shop.mutate("payment.record", { orderId, method: "UPI" });
}

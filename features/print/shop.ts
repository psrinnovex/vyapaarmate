"use client";

import type { Order, Payment, Shop, World } from "@/features/sync/model";
import type { Snapshot } from "@/features/sync/client";
import { kitchenTicket, shopBill } from "./receipt";
import { printDocument, printSettings } from "./web";
import { localKey } from "@/features/sync/demo-scope";

/** True while this device's change that made the order is not yet saved by the server, so its bill number is only a guess. */
export function unconfirmed(snap: Pick<Snapshot, "pending">, orderId: string) {
  return snap.pending.some((m) => `o_${m.id}` === orderId);
}

interface Source {
  getSnapshot(): Pick<Snapshot, "pending" | "world">;
  subscribe(listener: () => void): () => void;
}

/** The order once the server has saved it with its number, waiting up to `ms`; null if it is still waiting (offline). */
export function whenSaved(client: Source, orderId: string, ms = 4000): Promise<Order | null> {
  const ready = () => {
    const snap = client.getSnapshot();
    return unconfirmed(snap, orderId) ? null : (snap.world.orders[orderId] ?? null);
  };
  const now = ready();
  if (now) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = (order: Order | null) => {
      clearTimeout(timer);
      stop();
      resolve(order);
    };
    const stop = client.subscribe(() => {
      const order = ready();
      if (order) done(order);
    });
    const timer = setTimeout(() => done(null), ms);
  });
}

/** The bill for an order on this device's printer (paper, footer, QR and copies from Printer and bills). */
export function printBill(order: Order, shop: Shop, world?: Pick<World, "payments"> | null, opts: { duplicate?: boolean; paper?: "58" | "80" | "a4"; dialog?: boolean; unconfirmed?: boolean } = {}) {
  const s = printSettings();
  const payment = world ? (Object.values(world.payments).find((p: Payment) => p.orderId === order.id && p.status === "COMPLETED") ?? null) : null;
  const paper = opts.paper ?? s.paper;
  return printDocument(shopBill(order, shop, { paper, footer: s.footer, payQr: s.payQr, payment, duplicate: opts.duplicate, unconfirmed: opts.unconfirmed }), { paper, dialog: opts.dialog });
}

/** Prints a bill just made at the counter with the number the server gives it; offline, it prints without a number. */
export async function printSavedBill(client: Source, order: Order, shop: Shop) {
  const saved = await whenSaved(client, order.id);
  return printBill(saved ?? order, shop, client.getSnapshot().world, { unconfirmed: !saved });
}

/** The kitchen ticket for an order, one copy. */
export function printKitchen(order: Order, shop: Shop, reprint = false) {
  const s = printSettings();
  return printDocument(kitchenTicket(order, shop, { reprint }), { paper: s.paper === "a4" ? "80" : s.paper, copies: 1 });
}

const printed = new Set<string>();

/** Prints the kitchen ticket once per order on this device, when Kitchen tickets is on. */
export function autoKitchen(order: Order, shop: Shop) {
  if (!printSettings().kitchen) return;
  const key = localKey(`kot:${order.id}`);
  try {
    if (printed.has(key) || sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    if (printed.has(key)) return;
  }
  printed.add(key);
  void printKitchen(order, shop);
}

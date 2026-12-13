"use client";

import type { Order, Payment, Shop, World } from "@/features/sync/model";
import { kitchenTicket, shopBill } from "./receipt";
import { printDocument, printSettings } from "./web";
import { localKey } from "@/features/sync/demo-scope";

/** The bill for an order on this device's printer (paper, footer, QR and copies from Printer and bills). */
export function printBill(order: Order, shop: Shop, world?: Pick<World, "payments"> | null, opts: { duplicate?: boolean; paper?: "58" | "80" | "a4"; dialog?: boolean } = {}) {
  const s = printSettings();
  const payment = world ? (Object.values(world.payments).find((p: Payment) => p.orderId === order.id && p.status === "COMPLETED") ?? null) : null;
  const paper = opts.paper ?? s.paper;
  return printDocument(shopBill(order, shop, { paper, footer: s.footer, payQr: s.payQr, payment, duplicate: opts.duplicate }), { paper, dialog: opts.dialog });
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

"use client";

import { openIn } from "@/features/cities";
import { distanceKm, kmText, reachOf } from "@/features/geo";
import { platformFacts } from "@/features/platform";
import { useEffect, useMemo, useState } from "react";
import { useNow, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { istDay, isFood, phonePattern, upiPattern, type Item, type Shop, type Ticket, type TicketMessage, type World } from "@/features/sync/model";
import { TITLE as REASON_TITLE } from "@/features/support/mitra";
import { billingOf, FOUNDING_LIMIT, KIND_LABEL, type Billing, type PlanKey, type TicketMeta, type TicketStatus } from "./data";

/** The synced world has loaded (the platform's log and every business's). */
export function useReady() {
  return useSnapshot().ready;
}

export type ShopState = "trading" | "waiting" | "sentback" | "paused" | "suspended" | "closed";
export const SHOP_STATE: Record<ShopState, { text: string; tone: string }> = {
  trading: { text: "Trading", tone: "ok" },
  waiting: { text: "Waiting approval", tone: "wait" },
  sentback: { text: "Sent back", tone: "bad" },
  paused: { text: "Paused by owner", tone: "" },
  suspended: { text: "Suspended", tone: "bad" },
  closed: { text: "Closed by owner", tone: "" }
};

export interface ShopRow {
  shop: Shop;
  state: ShopState;
  billing: Billing;
  lastOrderAt: number | null;
  suspended: { at: number; reason: string } | null;
}

export function shopState(shop: Shop): ShopState {
  if (shop.status === "CLOSED") return "closed";
  if (shop.suspended) return "suspended";
  if (shop.status === "PENDING") return "waiting";
  if (shop.status === "REJECTED") return "sentback";
  return shop.open ? "trading" : "paused";
}

export function directory(world: World): ShopRow[] {
  const last: Record<string, number> = {};
  for (const o of Object.values(world.orders)) if (!last[o.shopId] || o.createdAt > last[o.shopId]) last[o.shopId] = o.createdAt;
  return Object.values(world.shops).map((shop) => ({
    shop,
    state: shopState(shop),
    billing: billingOf(shop),
    lastOrderAt: last[shop.id] ?? null,
    suspended: shop.suspended ?? null
  }));
}

export function useDirectory() {
  const world = useSnapshot().world;
  return useMemo(() => directory(world), [world]);
}

export function planCounts(rows: ShopRow[]) {
  const counts: Record<PlanKey, number> = { free: 0, founding: 0, growth: 0, pro: 0 };
  for (const r of rows) if (r.shop.status === "APPROVED") counts[r.billing.plan] += 1;
  return counts;
}

/** A place is taken on registering and kept after the free months, as the server counts them. */
export function foundingLeft(rows: ShopRow[]) {
  return Math.max(0, FOUNDING_LIMIT - rows.filter((r) => r.shop.founding).length);
}

export function ordersToday(world: World, now: number) {
  if (!now) return [];
  const day = istDay(now);
  return Object.values(world.orders).filter((o) => istDay(o.createdAt) === day);
}

// ---------- Approval checks (A04) ----------
export interface Check {
  name: string;
  gave: string;
  result: { text: string; tone: string };
}

export function checksFor(shop: Shop, items: Item[]): Check[] {
  const food = isFood(shop.kind);
  const marked = items.filter((i) => i.food).length;
  const checks: Check[] = [
    // What the shop typed is checked for its form here; documents are checked by opening them (A04).
    {
      name: "Owner",
      gave: `${shop.owner}, +91 ${shop.phone.slice(0, 5)} ${shop.phone.slice(5)}`,
      result: phonePattern.test(shop.phone) ? { text: "Given", tone: "ok" } : { text: "Phone not valid", tone: "bad" }
    },
    {
      name: "UPI ID",
      gave: shop.upi || "Not given",
      result: upiPattern.test(shop.upi) ? { text: "Given", tone: "ok" } : { text: "UPI ID not valid", tone: "bad" }
    },
    { name: "PAN", gave: `Card for ${shop.legalName || shop.name}`, result: { text: "Open to check", tone: "ok" } },
    shop.gstin
      ? { name: "GST", gave: `Regular, ${shop.gstin}`, result: { text: "Open to check", tone: "ok" } }
      : { name: "GST", gave: "Not registered (declared)", result: { text: "Nothing to check", tone: "" } },
    // FSSAI is checked only where it applies: food shops, or a shop that gave a number (a kirana).
    ...(food
      ? [{ name: "FSSAI", gave: shop.fssai || "Not given", result: shop.fssai ? { text: "Open to check", tone: "ok" } : { text: "Number missing", tone: "bad" } }]
      : shop.fssai
        ? [{ name: "FSSAI", gave: `${shop.fssai}, given by the shop`, result: { text: "Given", tone: "ok" } }]
        : []),
    { name: "Address", gave: shop.address, result: shop.address.trim().length >= 10 ? { text: "Given", tone: "ok" } : { text: "Too short", tone: "bad" } },
    pinCheck(shop),
    {
      name: "Menu",
      gave: `${items.length} ${items.length === 1 ? "item" : "items"}${food ? (marked === items.length ? ", veg marks set" : `, ${items.length - marked} without a veg mark`) : ""}`,
      result: items.length && (!food || marked === items.length) ? { text: "Passed", tone: "ok" } : { text: "Needs items", tone: "wait" }
    }
  ];
  if (shop.kind === "clinic") checks.push({ name: "Doctors", gave: "Registration number for each doctor", result: { text: "Check on the council's site", tone: "wait" } });
  return checks;
}

/**
 * The shop's pin decides which customers find it (docs/reach.md). The team opens it on a map and
 * compares it with the address before approving; an owner's later move shows here until checked.
 */
/** Whether a shop's pin is where VyapaarMate isn't open yet: the server refuses to approve it (server/sync/service.ts). */
export const outsideCities = (shop: Shop) => syncMode() === "remote" && Boolean(shop.geo) && !openIn(platformFacts().served, shop.geo);

export function pinCheck(shop: Shop): Check {
  if (!shop.geo) return { name: "Shop pin", gave: "No pin yet", result: { text: "Set the pin", tone: "bad" } };
  const at = `${shop.geo.lat.toFixed(5)}, ${shop.geo.lng.toFixed(5)}, reach ${reachOf(shop)} km`;
  if (outsideCities(shop)) return { name: "Shop pin", gave: at, result: { text: "Outside the open cities", tone: "bad" } };
  if (!shop.geoAnchor) return { name: "Shop pin", gave: at, result: { text: "Check it on the map", tone: "wait" } };
  const moved = distanceKm(shop.geoAnchor, shop.geo);
  return moved > 0.05
    ? { name: "Shop pin", gave: at, result: { text: `Moved ${kmText(moved)} since checked`, tone: "wait" } }
    : { name: "Shop pin", gave: at, result: { text: "Checked", tone: "ok" } };
}

export const missing = (checks: Check[]) => checks.filter((c) => c.result.tone === "wait" || c.result.tone === "bad");

// ---------- Tickets ----------
export interface TicketRow {
  id: string;
  /** The business the ticket is about (the asker's, an order's, or the one a complaint names). */
  shopId: string | null;
  shopName: string;
  from: string;
  subject: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: TicketStatus;
  at: number;
  meta: TicketMeta;
  /** The teammate's account id (world.cases), or null. */
  assignee: string | null;
  linkedOrder: string | null;
  /** From a customer (an order report, a public form) rather than a business owner. */
  customer: boolean;
  /** What the asker wrote when opening it, and the conversation since. */
  detail: string;
  thread: TicketMessage[];
  /** The asker's device report, attached when the ticket was opened. */
  device: string;
}

/**
 * What the team and the customer call a ticket: the public forms' own VM-2701-XXXXX reference, or for
 * a ticket opened in the apps (id tk_ and the change id) a short one from the end of its id.
 */
export function ticketRefOf(id: string) {
  return /^VM-/i.test(id) ? id.toUpperCase() : `#${id.replace(/[^a-z0-9]/gi, "").slice(-5).toUpperCase()}`;
}

/** Where a ticket came from and what it is about, for the inbox. */
function metaOf(t: Ticket): TicketMeta {
  const customer = !!(t.phone || t.account || t.contact);
  const how = t.type === "complaint" ? "complaint form" : t.type === "data" ? "data request" : t.type === "listing" ? "listing report" : t.via === "mitra" ? "handed over by Mitra" : customer && t.shopId ? "order report" : "chat";
  return {
    ref: ticketRefOf(t.id),
    channel: `${customer || t.type ? "Customer" : "Shop owner"}, ${how}`,
    kind: t.type === "complaint" ? "Complaint" : t.type === "data" ? "Data request" : t.type === "listing" ? "Listing report" : t.reason ? REASON_TITLE[t.reason] : customer && t.shopId ? "Order problem" : "Question",
    dueHours: t.priority === "HIGH" ? 4 : t.priority === "MEDIUM" ? 24 : 72,
    language: t.reason === "language" ? "Not English, ask which" : "English"
  };
}

export function ticketRows(world: World): TicketRow[] {
  const rows: TicketRow[] = [];
  for (const t of Object.values(world.tickets)) {
    const c = world.cases[t.id];
    // A customer's chat about an order belongs with that order's shop; a complaint with the shop it names.
    const shopId = t.shopId ?? (t.orderId ? (world.orders[t.orderId]?.shopId ?? null) : null) ?? t.aboutShop ?? null;
    rows.push({
      id: t.id,
      shopId,
      shopName: (shopId && world.shops[shopId]?.name) || "VyapaarMate",
      from: t.from,
      subject: t.subject,
      priority: t.priority,
      status: t.status,
      at: t.at,
      meta: metaOf(t),
      assignee: c?.assignee ?? null,
      linkedOrder: c?.orderId ?? t.orderId ?? null,
      customer: !!(t.phone || t.account || t.contact || t.type),
      detail: t.detail ?? "",
      thread: t.thread ?? [],
      device: t.device ?? ""
    });
  }
  return rows.sort((a, b) => a.at + a.meta.dueHours * 3_600_000 - (b.at + b.meta.dueHours * 3_600_000));
}

export function useTickets(): TicketRow[] {
  const world = useSnapshot().world;
  return useMemo(() => ticketRows(world), [world]);
}

// ---------- Sync delay ----------
let samples: number[] = [];

/** 95th percentile of how long changes take to reach this device, from the events it receives. */
export function useSyncDelay() {
  const snap = useSnapshot();
  const [p95, setP95] = useState<number | null>(() => pct(samples));
  useSyncEvents((event, own) => {
    const delay = Math.max(1, Date.now() - event.at);
    if (!own && delay < 30_000) {
      samples = [...samples.slice(-59), delay];
      setP95(pct(samples));
    }
  });
  const trip = snap.lastRoundTrip;
  useEffect(() => {
    if (trip === null) return;
    samples = [...samples.slice(-59), trip / 2];
    const raf = requestAnimationFrame(() => setP95(pct(samples)));
    return () => cancelAnimationFrame(raf);
  }, [trip]);
  return p95;
}

function pct(list: number[]) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]);
}

export { useNow, useSnapshot, KIND_LABEL };

/** The latest sync delay samples (oldest first), for the health chart. */
export function delaySamples() {
  return samples;
}

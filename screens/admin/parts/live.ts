"use client";

import { distanceKm, kmText, reachOf } from "@/features/geo";
import { useEffect, useMemo, useState } from "react";
import { useNow, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { istDay, isFood, phonePattern, upiPattern, type Item, type Shop, type Ticket, type TicketMessage, type World } from "@/features/sync/model";
import { TITLE as REASON_TITLE } from "@/features/support/mitra";
import { billingOf, FOUNDING_LIMIT, KIND_LABEL, LOCAL_TICKETS, SYNC_TICKET_META, type Billing, type PlanKey, type TicketMeta, type TicketStatus } from "./data";
import { useAdmin, type AdminState } from "./store";

/** Both stores are ready (the browser has loaded the demo world and the console's own state). */
export function useReady() {
  const snap = useSnapshot();
  const admin = useAdmin();
  return snap.ready && admin.base > 0;
}

export type ShopState = "trading" | "waiting" | "sentback" | "paused" | "suspended";
export const SHOP_STATE: Record<ShopState, { text: string; tone: string }> = {
  trading: { text: "Trading", tone: "ok" },
  waiting: { text: "Waiting approval", tone: "wait" },
  sentback: { text: "Sent back", tone: "bad" },
  paused: { text: "Paused by owner", tone: "" },
  suspended: { text: "Suspended", tone: "bad" }
};

export interface ShopRow {
  shop: Shop;
  state: ShopState;
  billing: Billing;
  lastOrderAt: number | null;
  suspended: { at: number; reason: string } | null;
}

export function shopState(shop: Shop, admin: AdminState): ShopState {
  if (admin.suspended[shop.id]) return "suspended";
  if (shop.status === "PENDING") return "waiting";
  if (shop.status === "REJECTED") return "sentback";
  return shop.open ? "trading" : "paused";
}

export function directory(world: World, admin: AdminState): ShopRow[] {
  const last: Record<string, number> = {};
  for (const o of Object.values(world.orders)) if (!last[o.shopId] || o.createdAt > last[o.shopId]) last[o.shopId] = o.createdAt;
  return Object.values(world.shops).map((shop) => ({
    shop,
    state: shopState(shop, admin),
    billing: billingOf(shop, !!admin.suspended[shop.id], admin.approved[shop.id]),
    lastOrderAt: last[shop.id] ?? null,
    suspended: admin.suspended[shop.id] ?? null
  }));
}

export function useDirectory() {
  const world = useSnapshot().world;
  const admin = useAdmin();
  return useMemo(() => directory(world, admin), [world, admin]);
}

export function planCounts(rows: ShopRow[]) {
  const counts: Record<PlanKey, number> = { free: 0, founding: 0, growth: 0, pro: 0 };
  for (const r of rows) if (r.shop.status === "APPROVED") counts[r.billing.plan] += 1;
  return counts;
}

export function foundingLeft(rows: ShopRow[]) {
  return FOUNDING_LIMIT - planCounts(rows).founding;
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
    {
      name: "Owner",
      gave: `${shop.owner}, +91 ${shop.phone.slice(0, 5)} ${shop.phone.slice(5)}, phone verified`,
      result: phonePattern.test(shop.phone) ? { text: "Passed", tone: "ok" } : { text: "Phone not verified", tone: "bad" }
    },
    {
      name: "UPI ID",
      gave: `${shop.upi}, ₹1 name check: ${shop.name}`,
      result: upiPattern.test(shop.upi) ? { text: "Passed", tone: "ok" } : { text: "UPI ID not valid", tone: "bad" }
    },
    { name: "PAN", gave: "Document uploaded; name matches the legal name", result: { text: "Passed", tone: "ok" } },
    shop.gstin
      ? { name: "GST", gave: `Regular, ${shop.gstin}`, result: { text: "Passed", tone: "ok" } }
      : { name: "GST", gave: "Not registered (declared)", result: { text: "Nothing to check", tone: "" } },
    // FSSAI is checked only where it applies: food shops, or a shop that gave a number (a kirana).
    ...(food
      ? [{ name: "FSSAI", gave: `${shop.fssai}, registration certificate uploaded`, result: { text: "Expiry date missing", tone: "wait" } }]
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
export function pinCheck(shop: Shop): Check {
  if (!shop.geo) return { name: "Shop pin", gave: "No pin yet", result: { text: "Set the pin", tone: "bad" } };
  const at = `${shop.geo.lat.toFixed(5)}, ${shop.geo.lng.toFixed(5)}, reach ${reachOf(shop)} km`;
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
  shopId: string | null;
  shopName: string;
  from: string;
  subject: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: TicketStatus;
  at: number;
  meta: TicketMeta;
  assignee: string | null;
  linkedOrder: string | null;
  local: boolean;
  /** The real conversation (synced tickets); null for the design's sample tickets. */
  thread: TicketMessage[] | null;
  /** The asker's device report, attached when the ticket was opened. */
  device: string;
}

/** Where a synced ticket came from and what it is about, for the inbox. */
function syncMeta(t: Ticket): TicketMeta {
  const customer = !!(t.phone || t.account);
  const how = t.via === "mitra" ? "handed over by Mitra" : customer && t.shopId ? "order report" : "chat";
  return {
    ref: t.id.toUpperCase(),
    channel: `${customer ? "Customer" : "Shop owner"}, ${how}`,
    kind: t.reason ? REASON_TITLE[t.reason] : customer && t.shopId ? "Order problem" : "Question",
    dueHours: t.priority === "HIGH" ? 4 : t.priority === "MEDIUM" ? 24 : 72,
    assignee: null,
    language: t.reason === "language" ? "Not English, ask which" : "English"
  };
}

export function useTickets(): TicketRow[] {
  const world = useSnapshot().world;
  const admin = useAdmin();
  return useMemo(() => {
    const rows: TicketRow[] = [];
    for (const t of Object.values(world.tickets)) {
      const meta = SYNC_TICKET_META[t.id] ?? syncMeta(t);
      const over = admin.tickets[t.id] ?? {};
      // A customer's chat about an order belongs with that order's shop.
      const shopId = t.shopId ?? (t.orderId ? (world.orders[t.orderId]?.shopId ?? null) : null);
      rows.push({
        id: t.id,
        shopId: t.shopId,
        shopName: (shopId && world.shops[shopId]?.name) || "VyapaarMate",
        from: t.from,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        at: t.at,
        meta,
        assignee: over.assignee !== undefined ? over.assignee : meta.assignee,
        linkedOrder: over.linkedOrder ?? t.orderId ?? null,
        local: false,
        thread: t.thread ?? null,
        device: t.device ?? ""
      });
    }
    if (admin.base) {
      for (const t of LOCAL_TICKETS) {
        const over = admin.tickets[t.id] ?? {};
        rows.push({
          id: t.id,
          shopId: t.shopId,
          shopName: t.shopName,
          from: t.from,
          subject: t.subject,
          priority: t.priority,
          status: over.status ?? t.status,
          at: admin.base - t.ago,
          meta: t.meta,
          assignee: over.assignee !== undefined ? over.assignee : t.meta.assignee,
          linkedOrder: over.linkedOrder ?? null,
          local: true,
          thread: null,
          device: ""
        });
      }
    }
    return rows.sort((a, b) => a.at + a.meta.dueHours * 3_600_000 - (b.at + b.meta.dueHours * 3_600_000));
  }, [world, admin]);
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

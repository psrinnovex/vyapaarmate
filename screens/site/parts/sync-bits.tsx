"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { serverSnapshot, type NetStatus, type SyncClient } from "@/features/sync/client";
import { inr } from "@/features/sync/format";
import type { Item, Mutation, SyncEvent, World } from "@/features/sync/model";
import { deviceClient } from "@/features/sync/runtime";
import { DEMO_OWNER_SHOP } from "@/features/sync/seed";

/** Who made a change, in the log's words. */
export const DEVICE_NAMES: Record<string, string> = {
  "owner-phone": "owner phone",
  "counter-computer": "counter screen",
  "customer-phone": "customer",
  "customer-web": "customer",
  "owner-web": "owner's computer",
  "admin-web": "VyapaarMate team",
  vyapaarmate: "VyapaarMate",
  whatsapp: "WhatsApp"
};

const LATENCY: Record<string, [number, number]> = {
  "lab-phone": [160, 300],
  "lab-counter": [120, 260],
  "lab-customer": [220, 420]
};

/**
 * One demo device in this tab (owner's phone, counter screen, customer's phone), started on mount.
 * The network is slower than real life on purpose, so a change can be watched travelling.
 */
export function useDevice(key: string): { client: SyncClient; snap: ReturnType<SyncClient["getSnapshot"]> } {
  const client = useMemo(() => deviceClient(key), [key]);
  useEffect(() => {
    client.start();
    const [lo, hi] = LATENCY[key] ?? [100, 240];
    client.setLatency(() => lo + Math.random() * (hi - lo));
  }, [client, key]);
  const snap = useSyncExternalStore(client.subscribe, client.getSnapshot, () => serverSnapshot);
  return { client, snap };
}

/** Confirmed events of the demo shop, newest first. */
export function useShopLog(client: SyncClient, limit = 6) {
  const [events, setEvents] = useState<SyncEvent[]>([]);
  useEffect(
    () =>
      client.onEvent((event) => {
        if (event.shopId !== DEMO_OWNER_SHOP || event.kind === "message.status") return;
        setEvents((list) => [event, ...list].slice(0, limit));
      }),
    [client, limit]
  );
  return events;
}

export function useShopItems(world: World, names: string[]) {
  return useMemo(() => {
    const all = Object.values(world.items).filter((i) => i.shopId === DEMO_OWNER_SHOP);
    return names.map((n) => all.find((i) => i.name === n)).filter(Boolean) as Item[];
  }, [world.items, names]);
}

export function dotState(status: NetStatus, pending = 0) {
  if (status === "offline") return "offline";
  if (status === "syncing" || status === "connecting" || pending > 0) return "syncing";
  return undefined;
}

export function statusWords(status: NetStatus, pending: number, ready: boolean) {
  if (!ready) return "Connecting";
  const changes = `${pending} ${pending === 1 ? "change" : "changes"}`;
  if (status === "offline") return pending ? `Offline, ${changes} saved` : "Offline";
  if (pending) return `Sending ${changes}`;
  if (status === "syncing") return "Catching up";
  return "Live";
}

/** A queued change in words, for "saved on this screen" lists. */
export function describe(m: Mutation, world: World) {
  const args = m.args as Record<string, unknown>;
  if (m.name === "item.available") {
    const item = world.items[String(args.itemId)];
    return `${item?.name ?? "Item"} ${args.available ? "back in stock" : "sold out"}`;
  }
  const order = world.orders[String(args.orderId)];
  if (m.name === "order.status") return `#${order?.token ?? "?"} ${String(args.status).toLowerCase()}`;
  if (m.name === "payment.record") return `${args.method === "CASH" ? "Cash" : "UPI"} ${order ? inr(order.total) : ""} for #${order?.token ?? "?"}`;
  return m.name;
}

const clockFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
export const clockTime = (at: number) => clockFormat.format(at);

"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useShortcuts } from "@/ui/vm";
import { SyncProvider, useSnapshot } from "@/features/sync/react";
import { ownerKey } from "@/features/sync/runtime";
import { istDay, type Order, type OrderStatus, type OrderType, type Shop, type World } from "@/features/sync/model";
import { inr } from "@/features/sync/format";

/** Shops the live console boards run on: seeded demo businesses, or the signed-in owner's business. */
import { BUSINESS as COUNTER_SHOP, CLINIC_BUSINESS as CLINIC_SHOP, SALON_BUSINESS as SALON_SHOP } from "@/features/sync/business";
export { COUNTER_SHOP, SALON_SHOP, CLINIC_SHOP };

/** Connects a board to the owner's device for one shop. */
export function OwnerSync({ shop = COUNTER_SHOP, children }: { shop?: string; children: ReactNode }) {
  return <SyncProvider device={ownerKey(shop)}>{children}</SyncProvider>;
}

/** A clock that ticks; 0 on the server and in the first client render. */
export function useClock(ms = 15_000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, ms);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [ms]);
  return now;
}

export function shopOrders(world: World, shopId: string) {
  return Object.values(world.orders).filter((o) => o.shopId === shopId);
}

export const ACTIVE: OrderStatus[] = ["NEW", "ACCEPTED", "PREPARING", "READY"];
export const isActive = (o: Pick<Order, "status">) => ACTIVE.includes(o.status);

export function isToday(at: number, now: number) {
  return now > 0 && istDay(at) === istDay(now);
}

/**
 * The order a route's `[id]` names: an order id, else today's token (#141), else the best
 * candidate (the demo links in the designs all say 143).
 */
export function findOrder(world: World, shopId: string, param: string, prefer: (o: Order) => boolean = isActive): Order | null {
  const direct = world.orders[param];
  if (direct && direct.shopId === shopId) return direct;
  const list = shopOrders(world, shopId).sort((a, b) => b.createdAt - a.createdAt);
  const token = Number(decodeURIComponent(param).replace(/^#/, ""));
  if (token) {
    const byToken = list.find((o) => o.token === token);
    if (byToken) return byToken;
  }
  return list.find(prefer) ?? list[0] ?? null;
}

export function typeWord(type: OrderType) {
  return { PICKUP: "Pickup", DINE_IN: "Eat here", DELIVERY: "Delivery", SERVICE_AT_LOCATION: "At the shop" }[type];
}

/** Status words from the counter boards. */
export function statusChip(order: Pick<Order, "status" | "type">): { cls: string; text: string } {
  switch (order.status) {
    case "NEW":
      return { cls: "chip new", text: "New" };
    case "ACCEPTED":
      return { cls: "chip wait", text: "Accepted" };
    case "PREPARING":
      return { cls: "chip wait", text: "Preparing" };
    case "READY":
      return { cls: "chip ok", text: "Ready" };
    case "DELIVERED":
      return { cls: "chip", text: order.type === "DINE_IN" ? "Served" : order.type === "DELIVERY" ? "Delivered" : "Handed over" };
    default:
      return { cls: "chip bad", text: "Cancelled" };
  }
}

export function payChip(order: Pick<Order, "pay" | "method" | "claim">): { cls: string; text: string } {
  if (order.pay === "PENDING" && order.claim?.open) return { cls: "chip new", text: "Says paid, check UPI" };
  if (order.pay === "PENDING" && order.claim) return { cls: "chip bad", text: "UPI not received" };
  if (order.pay === "COMPLETED") return order.method === "UPI" ? { cls: "chip ok", text: "UPI confirmed" } : order.method === "ONLINE" ? { cls: "chip ok", text: "Paid online" } : { cls: "chip ok", text: "Cash" };
  if (order.pay === "REFUNDED") return { cls: "chip bad", text: "Refunded" };
  if (order.pay === "FAILED") return { cls: "chip bad", text: "Payment failed" };
  return order.method === "UPI" ? { cls: "chip wait", text: "UPI being paid" } : order.method === "ONLINE" ? { cls: "chip wait", text: "Paying online" } : { cls: "chip wait", text: "Pay at counter" };
}

/** The next step at the counter and its key: accept (a), ready (r), done (d). */
export function counterStep(order: Pick<Order, "status" | "type">): { to: OrderStatus; label: string; short: string; key: "a" | "r" | "d"; cls: string } | null {
  switch (order.status) {
    case "NEW":
      return { to: "ACCEPTED", label: "Accept order", short: "Accept", key: "a", cls: "btn signal sm" };
    case "ACCEPTED":
    case "PREPARING":
      return order.type === "DINE_IN"
        ? { to: "DELIVERED", label: "Mark served", short: "Served", key: "d", cls: "btn out sm" }
        : { to: "READY", label: "Mark ready", short: "Ready", key: "r", cls: "btn out sm" };
    case "READY":
      return {
        to: "DELIVERED",
        label: order.type === "DELIVERY" ? "Mark delivered" : "Handed over",
        short: order.type === "DELIVERY" ? "Delivered" : "Handed over",
        key: "d",
        cls: "btn ink sm"
      };
    default:
      return null;
  }
}

export const itemsText = (order: Pick<Order, "lines">) => order.lines.map((l) => `${l.name} ×${l.qty}`).join(", ");

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/** "just now", "4 min", "1 hr 5 min": how long ago, for counter cards. */
export function mins(at: number, now: number) {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} hr ${m % 60} min`;
}

export function stepAt(order: Order, status: OrderStatus) {
  for (let i = order.steps.length - 1; i >= 0; i--) if (order.steps[i].status === status) return order.steps[i].at;
  return null;
}

/** Money that reached the shop today (refunds taken out). */
export function moneyToday(world: World, shopId: string, now: number) {
  let total = 0;
  let upi = 0;
  let cash = 0;
  for (const p of Object.values(world.payments)) {
    if (p.shopId !== shopId || p.status !== "COMPLETED" || !isToday(p.at, now)) continue;
    total += p.amount;
    if (p.method === "UPI") upi += p.amount;
    else cash += p.amount;
  }
  return { total, upi, cash };
}

export function shopOf(world: World, shopId: string): Shop | undefined {
  return world.shops[shopId];
}

/** Washes its children green once each time `value` changes (own changes and other devices'). */
export function FlashOnChange({ value, children, className = "", style }: { value: unknown; children: ReactNode; className?: string; style?: CSSProperties }) {
  const [prev, setPrev] = useState(value);
  const [n, setN] = useState(0);
  if (prev !== value) {
    setPrev(value);
    setN(n + 1);
  }
  return (
    <span key={n} className={`${n ? "flash " : ""}${className}`} style={style}>
      {children}
    </span>
  );
}

/** A money figure that counts to its new value instead of jumping. */
export function Money({ paise, className, style }: { paise: number; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState(paise);
  const from = useRef(paise);
  useEffect(() => {
    const start = from.current;
    if (start === paise) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !start) {
      from.current = paise;
      const t = window.setTimeout(() => setShown(paise), 0);
      return () => window.clearTimeout(t);
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(start + (paise - start) * eased);
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [paise]);
  return (
    <FlashOnChange value={paise} className={className} style={style}>
      {inr(shown === paise ? shown : Math.round(shown / 100) * 100)}
    </FlashOnChange>
  );
}

// ---------- sound ----------

let audio: AudioContext | null = null;

function context() {
  if (typeof window === "undefined") return null;
  try {
    if (!audio) audio = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

/** Browsers start sound only after a tap or key press; call once per page. */
export function useUnlockSound() {
  useEffect(() => {
    const unlock = () => {
      context();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
}

/** The soundbox chime: two notes for a new order, one low note for calling a token. */
export function chime(kind: "order" | "call" = "order") {
  const ctx = context();
  if (!ctx || ctx.state !== "running") return;
  const notes = kind === "order" ? [880, 1318.5] : [659.3, 523.3];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.18;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}

// ---------- keyboard ----------

const INTERACTIVE = "a[href], button, input, textarea, select, summary, [role=button], [role=radio], [role=switch], [role=option], [contenteditable=true]";

/**
 * List keys for console boards: j/k or ArrowDown/ArrowUp move the highlight, Enter opens it.
 * Enter and arrows are left alone while a button, link or field has focus, so they keep working.
 */
export function useListKeys({ count, onMove, onOpen, enabled = true }: { count: number; onMove: (delta: 1 | -1) => void; onOpen: () => void; enabled?: boolean }) {
  const latest = useRef({ count, onMove, onOpen });
  useEffect(() => {
    latest.current = { count, onMove, onOpen };
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (document.querySelector(".sheet-panel")) return;
      const typing = target.matches?.("input, textarea, select") || target.isContentEditable;
      if (typing) return;
      const onControl = !!target.closest?.(INTERACTIVE) && !target.closest?.("[data-hl-row]");
      const { count: n, onMove: move, onOpen: open } = latest.current;
      if (!n) return;
      if (event.key === "j" || event.key === "k") {
        event.preventDefault();
        move(event.key === "j" ? 1 : -1);
      } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !onControl) {
        event.preventDefault();
        move(event.key === "ArrowDown" ? 1 : -1);
      } else if (event.key === "Enter" && !onControl) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

/**
 * Single-key page actions (a, r, d, n...). Handlers can change every render; the listener stays.
 * The console's "g r" (reports) is kept working on pages that use "r".
 */
export function useKeys(handlers: Record<string, () => void>, enabled = true) {
  const router = useRouter();
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  const keys = Object.keys(handlers).sort().join("|");
  const map = useMemo(() => {
    const list = keys.split("|").filter(Boolean);
    const m: Record<string, () => void> = {};
    for (const k of list) m[k] = () => ref.current[k]?.();
    if (list.includes("r")) m["g r"] = () => router.push("/console/reports");
    return m;
  }, [keys, router]);
  useShortcuts(map, enabled);
}

/** Scrolls the highlighted row into view when the highlight moves. */
export function useScrollHighlight(id: string | null) {
  useEffect(() => {
    if (!id) return;
    const el = document.querySelector<HTMLElement>(`[data-hl-id="${CSS.escape(id)}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [id]);
}

/** Shown while the device connects to the demo server. */
export function Connecting({ dark }: { dark?: boolean }) {
  return (
    <p role="status" className="muted" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, padding: "12px 0", color: dark ? "#a6ada3" : undefined }}>
      <span className="live" style={{ background: "#7c847a" }} />
      Connecting to the shop
    </p>
  );
}

export function useReady() {
  return useSnapshot().ready;
}

/** true from 900px (the desktop boards), false below, null until known. */
export function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 900px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 900px)").matches,
    () => null
  );
}

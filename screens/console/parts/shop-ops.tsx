"use client";

import { useRouter } from "@/ui/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { toast } from "@/ui/vm";
import { SyncProvider, useClient, useNow, useSnapshot } from "@/features/sync/react";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { signedInName } from "@/features/sync/account";
import { BUSINESS } from "@/features/sync/business";
import { istDay, type Category, type Customer, type Item, type MutationArgs, type MutationName, type Order, type Payment, type World } from "@/features/sync/model";
import { readLocal, useLocal } from "./shop-ops-store";

export { BUSINESS as SHOP_ID };

/** Connects a part of a console page to the owner's sync client (one per tab, shared). */
export function OwnerSync({ children }: { children: ReactNode }) {
  return <SyncProvider device={ownerKey(BUSINESS)}>{children}</SyncProvider>;
}

/** "Masala dosa" -> "masala-dosa", "Idli (2)" -> "idli-2". */
export function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** The time now, for event handlers (kept out of render on purpose). */
export const stamp = () => Date.now();

export function firstName(name: string) {
  return name.split(" ")[0] ?? name;
}

/** The demo shop's rows, with console-only names and order applied. */
export function useShopData() {
  const snap = useSnapshot();
  const local = useLocal();
  const now = useNow(30_000);
  const { world, ready } = snap;
  return useMemo(() => {
    const shop = world.shops[BUSINESS];
    const today = now ? istDay(now) : "";
    const items = Object.values(world.items)
      .filter((i) => i.shopId === BUSINESS)
      .map((i) => (local.items[i.id]?.name ? { ...i, name: local.items[i.id].name as string } : i));
    // Sections live on the shop (names and order, as customers see them). Sections made on this
    // device before that stay here, at the end, until the owner adds them to the menu.
    const synced = Object.values(world.categories)
      .filter((c) => c.shopId === BUSINESS)
      .map((c) => ({ ...c, local: false }));
    const extra = local.newSections.map((s, i) => ({ id: s.id, shopId: BUSINESS, name: local.sectionNames[s.id] ?? s.name, sort: 1000 + i, local: true }));
    const sections: (Category & { local: boolean })[] = [...synced, ...extra].sort((a, b) => a.sort - b.sort);
    const orders = Object.values(world.orders).filter((o) => o.shopId === BUSINESS);
    const todays = orders.filter((o) => today && istDay(o.createdAt) === today);
    const payments = Object.values(world.payments).filter((p) => p.shopId === BUSINESS);
    const customers = Object.values(world.customers).filter((c) => c.shopId === BUSINESS);
    return { ready: ready && !!shop && !!now, shop, items, sections, orders, todays, payments, customers, now, today, world };
  }, [world, ready, local.items, local.sectionNames, local.newSections, now]);
}

export type ShopData = ReturnType<typeof useShopData>;

export function paidToday(payments: Payment[], today: string) {
  return payments.filter((p) => p.status === "COMPLETED" && istDay(p.at) === today);
}

export function waitingOrders(todays: Order[]) {
  return todays.filter((o) => o.pay === "PENDING" && o.status !== "CANCELLED");
}

export function itemBySlug(items: Item[], key: string) {
  return items.find((i) => slug(i.name) === key) ?? items.find((i) => i.id === key) ?? null;
}

export function customerBySlug(customers: Customer[], key: string) {
  return customers.find((c) => slug(c.name) === key) ?? customers.find((c) => c.id === key) ?? null;
}

export function ordersOf(world: World, customerId: string) {
  return Object.values(world.orders)
    .filter((o) => o.customerId === customerId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Runs a sync mutation and answers with a toast either way. */
export function useMutate() {
  const client = useClient();
  return <N extends MutationName>(name: N, args: MutationArgs[N]) => {
    const result = client.mutate(name, args);
    if (!result.ok) toast(result.error, { tone: "bad" });
    return result.ok;
  };
}

/** Who is at the counter: the signed-in account on a real shop, the staff PIN's person in the demo. */
export function currentPerson() {
  if (syncMode() === "remote") return signedInName() ?? "You";
  return readLocal().person || "Venkata";
}

// ---------- Motion ----------

function prefersReduced() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A number that counts to its new value when it changes, and washes green once.
 * `from` counts up on arrival (close of day); without it the first value shows as it is.
 */
export function Count({ value, format, from, ms = 600, className, style }: { value: number | undefined; format: (n: number) => string; from?: number; ms?: number; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState<number | undefined>(from !== undefined && value !== undefined ? from : value);
  const [wash, setWash] = useState(0);
  const last = useRef<number | undefined>(from !== undefined ? from : value);
  const frame = useRef(0);
  useEffect(() => {
    if (value === undefined) return;
    const start = last.current;
    last.current = value;
    // Nothing to count (a first value equal to `from`, such as 0 from 0): still show it.
    if (start === value) {
      frame.current = requestAnimationFrame(() => setShown((s) => (s === undefined ? value : s)));
      return () => cancelAnimationFrame(frame.current);
    }
    cancelAnimationFrame(frame.current);
    if (start === undefined || prefersReduced()) {
      frame.current = requestAnimationFrame(() => setShown(value));
      return;
    }
    const began = performance.now();
    const flashIt = from === undefined || start !== from;
    const tick = (t: number) => {
      const k = Math.min(1, (t - began) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(k >= 1 ? value : start + (value - start) * eased);
      if (k < 1) frame.current = requestAnimationFrame(tick);
      else if (flashIt) setWash((n) => n + 1);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [value, ms, from]);
  const text = shown === undefined ? "" : format(shown === value ? shown : Math.round(shown));
  return (
    <span key={wash} className={`${className ?? ""}${wash ? " flash" : ""}`} style={style}>
      {text}
    </span>
  );
}

/** Washes its words green once whenever `value` changes (not on the first value). */
export function Wash({ value, children, className, style }: { value: unknown; children: ReactNode; className?: string; style?: CSSProperties }) {
  const [seen, setSeen] = useState(value);
  const [n, setN] = useState(0);
  if (value !== seen) {
    setSeen(value);
    if (seen !== undefined && value !== undefined) setN(n + 1);
  }
  return (
    <span key={n} className={`${className ?? ""}${n ? " flash" : ""}`} style={style}>
      {children}
    </span>
  );
}

// ---------- Keyboard ----------

function typing(el: Element | null) {
  return !!el && (el.matches("input, textarea, select") || (el as HTMLElement).isContentEditable);
}

/**
 * Lists and tables: ArrowUp/ArrowDown (and Home/End) move between rows marked `data-row`,
 * Enter opens the row (its `data-href`, or a click). Rows use a roving tabindex.
 */
export function useRowNav() {
  const router = useRouter();
  return (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (typing(target)) return;
    const box = event.currentTarget;
    const rows = Array.from(box.querySelectorAll<HTMLElement>("[data-row]"));
    if (!rows.length) return;
    const row = target.closest<HTMLElement>("[data-row]");
    const at = row ? rows.indexOf(row) : -1;
    let next = -1;
    if (event.key === "ArrowDown") next = Math.min(rows.length - 1, at + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, at - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = rows.length - 1;
    else if (event.key === "Enter" && row && target === row) {
      event.preventDefault();
      if (row.dataset.href) router.push(row.dataset.href, { transitionTypes: ["nav-forward"] });
      else row.click();
      return;
    } else return;
    if (event.altKey) return;
    event.preventDefault();
    focusRow(rows, next);
  };
}

export function focusRow(rows: HTMLElement[], index: number) {
  rows.forEach((r, i) => (r.tabIndex = i === index ? 0 : -1));
  rows[index]?.focus();
}

/** `/` focuses this page's search box (runs before the shell's own handler). */
export function useSlash(ref: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (typing(event.target as Element) || document.querySelector(".sheet-panel")) return;
      if (!ref.current || ref.current.offsetParent === null) return;
      event.preventDefault();
      ref.current.focus();
      ref.current.select();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [ref]);
}

/** From a search box, ArrowDown goes into the list below it. */
export function intoList(event: KeyboardEvent<HTMLInputElement>, box: RefObject<HTMLElement | null>) {
  if (event.key !== "ArrowDown") return;
  const rows = Array.from(box.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
  if (!rows.length) return;
  event.preventDefault();
  focusRow(rows, 0);
}

// ---------- Files ----------

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Rupees typed by a person ("80", "131.25", "₹1,240") to integer paise, or null. */
export function toPaise(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function rupeesText(paise: number) {
  return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
}

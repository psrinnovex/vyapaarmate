"use client";

import { useCallback, useEffect, useState } from "react";
import type { Addons, Cycle, Limits, PaidPlan, PlanId, Renewal } from "./plans";

/** The website's calls to the billing API (server/billing). Signed-in owners only. */

export interface BillingSummary {
  shopId: string;
  plan: PlanId;
  planName: string;
  cycle: Cycle;
  status: "active" | "trialing" | "past_due";
  founding: boolean;
  foundingPrice: boolean;
  periodStart: number | null;
  periodEnd: number | null;
  graceUntil: number | null;
  cancelAtEnd: boolean;
  next: { plan: PlanId; cycle: Cycle; addons: Addons } | null;
  paidAhead: { plan: PaidPlan; cycle: Cycle; from: number; to: number } | null;
  renewal: { method: Renewal; mandate: string | null; next: { plan: PlanId; cycle: Cycle; at: number; base: number; total: number } | null };
  addons: Addons;
  limits: Limits;
  invoices: { id: string; number: string; kind: "invoice" | "credit"; issuedAt: number; total: number }[];
  payments: { provider: "sandbox" | "cashfree"; test: boolean };
  /** Paying VyapaarMate directly (UPI, bank transfer), checked by the team (server/billing/direct). */
  direct?: {
    payee: { name: string; upi: string | null; bank: { account: string; ifsc: string; bank: string } | null; phone: string | null };
    prices: { plan: PaidPlan; cycle: Cycle; total: number }[];
    claim: { id: string; amount: number; via: string; ref: string; at: number; status: "open" | "confirmed" | "rejected"; reason?: string } | null;
  };
}

/** The shop's own Cashfree account (server/payments/orders gatewayAccount). The secret key never comes back. */
export interface GatewayAccount {
  status: "none" | "onboarding" | "active" | "suspended" | "disconnected";
  mode: "sandbox" | "production" | null;
  /** Masked, for example "TEST••••7890". */
  appId: string | null;
  checkedAt: number | null;
  /** The website address to add in Cashfree's Whitelisting (the payment page opens there). */
  site: string;
  autoConfirm: boolean;
}

export interface FeeSummary {
  balance: number;
  open: number;
  paused: boolean;
  ordersLeft: number;
  thisMonth: { orders: number; customer: number; business: number };
  entries: { kind: "order" | "reversal" | "topup" | "welcome" | "adjust"; amount: number; customer: number; business: number; token: number | null; note: string | null; ref: string | null; at: number }[];
  payee?: { name: string; upi: string | null; bank: { account: string; ifsc: string; bank: string } | null; phone: string | null };
  claim?: { amount: number; via: string; ref: string; at: number; status: "open" | "confirmed" | "rejected"; purpose?: "plan" | "fees"; reason?: string } | null;
  /** Top-ups can be paid online here (the owner, with the gateway switched on). */
  online?: boolean;
}

export interface Quote {
  kind: "start" | "upgrade" | "renew" | "addons";
  plan: PaidPlan;
  cycle: Cycle;
  lines: { text: string; amount: number }[];
  base: number;
  credit: number;
  taxable: number;
  gst: number;
  total: number;
  periodStart: number;
  periodEnd: number;
  founding: boolean;
  /** Taken off by a plan coupon, before GST. */
  discount?: number;
  coupon?: string | null;
}

/** What a typed plan coupon does: free days start now; a percentage applies on the payment step. */
export type Redeemed = { kind: "percent"; code: string; plan: PaidPlan; value: number } | { kind: "days"; code: string; plan: PaidPlan; value: number; until: number };

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: init.body ? { "content-type": "application/json" } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
    cache: "no-store"
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

export const billing = {
  summary: () => call<BillingSummary>("/api/v2/billing"),
  quote: (plan: PaidPlan, cycle: Cycle, addons?: Addons, coupon?: string) => call<Quote>("/api/v2/billing/quote", { body: { plan, cycle, addons, coupon } }),
  checkout: (input: { plan: PaidPlan; cycle: Cycle; method: Renewal; addons?: Addons; returnTo?: string; coupon?: string; billing?: { address?: string; gstin?: string | null } }) =>
    call<{ id: string; url: string; total: number }>("/api/v2/billing/checkout", { body: input }),
  redeem: (code: string) => call<Redeemed>("/api/v2/billing/coupon", { body: { code } }),
  change: (plan: PlanId, cycle?: Cycle) => call<BillingSummary>("/api/v2/billing/change", { body: { plan, cycle } }),
  cancel: () => call<BillingSummary>("/api/v2/billing/cancel", { body: {} }),
  resume: () => call<BillingSummary>("/api/v2/billing/cancel", { method: "DELETE" }),
  stopAutopay: () => call<BillingSummary>("/api/v2/billing/autopay", { method: "DELETE" }),
  invoice: (id: string) => call<{ url: string }>(`/api/v2/billing/invoices/${id}`),
  founding: () => call<{ left: Record<string, number>; total: number; days: number }>("/api/v2/billing/founding"),
  account: () => call<GatewayAccount>("/api/v2/payments/account"),
  connect: (keys: { appId: string; secret: string }) => call<GatewayAccount>("/api/v2/payments/account", { body: keys }),
  disconnect: () => call<GatewayAccount>("/api/v2/payments/account", { method: "DELETE" }),
  claim: (input: { purpose?: "plan" | "fees"; plan?: PaidPlan; cycle?: Cycle; periods?: number; amountPaise: number; via: "upi" | "bank" | "cheque"; ref: string; note?: string }) =>
    call<{ id: string; status: "open" }>("/api/v2/billing/claim", { body: input }),
  fees: () => call<FeeSummary>("/api/v2/billing/fees"),
  /** A balance top-up paid online: opens /pay/<id>, then comes back to returnTo. */
  topUp: (amountPaise: number, returnTo?: string) => call<{ id: string; url: string; amount: number }>("/api/v2/billing/fees", { body: { amountPaise, returnTo } }),
  payOrder: (orderId: string, key?: string | null, returnTo?: string) => call<{ id: string; url: string }>("/api/v2/payments/order", { body: { orderId, key, returnTo } })
};

/** The shop's plan, loaded once and refreshed after each change. */
export function useBillingSummary(enabled = true) {
  const [data, setData] = useState<BillingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    billing
      .summary()
      .then((s) => {
        if (live) {
          setData(s);
          setError(null);
        }
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [enabled, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, reload, set: setData };
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" });
const yearFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
/** "26 May", or "26 May 2028" when it isn't this year. */
export function when(at: number | null | undefined) {
  if (!at) return "";
  const year = (t: number) => new Date(t + 330 * 60_000).getUTCFullYear();
  return year(at) === year(Date.now()) ? dateFmt.format(at) : yearFmt.format(at);
}

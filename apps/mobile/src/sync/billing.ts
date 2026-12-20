import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { BillingSummary, FeeSummary, GatewayAccount, Quote, Redeemed } from "@shared/billing/client";
import type { Addons, Cycle, PaidPlan, PlanId, Renewal } from "@shared/billing/plans";
import { api, ApiError } from "./account";
import { API_URL, VARIANT } from "./config";
import { appFetch, authHeaders } from "./runtime";

export type { BillingSummary, GatewayAccount, Quote, Redeemed };

/**
 * The apps' calls to the billing API (server/billing): the plan, quotes, checkout through the
 * gateway's page (opened in the phone's browser and back into the app), changes and invoices; and
 * the shop's own Cashfree keys and customers paying an order online through them.
 */

/** The app's own address for coming back from the payment page. */
export const RETURN_URL = `${VARIANT === "business" ? "com.pshrinnovex.vyapaarmate.business" : "com.pshrinnovex.vyapaarmate"}://payment`;

async function send<T>(path: string, method: "DELETE"): Promise<T> {
  let response: Response;
  try {
    response = await appFetch(`${API_URL}${path}`, { method, headers: authHeaders() });
  } catch {
    throw new ApiError(0, "No internet connection. Check it and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new ApiError(response.status, String(data.error ?? "Something went wrong. Try again."), data);
  return data as T;
}

export const billing = {
  summary: () => api<BillingSummary>("/api/v2/billing"),
  quote: (plan: PaidPlan, cycle: Cycle, addons?: Addons, coupon?: string) => api<Quote>("/api/v2/billing/quote", { plan, cycle, addons, coupon }),
  checkout: (input: { plan: PaidPlan; cycle: Cycle; method: Renewal; addons?: Addons; coupon?: string; billing?: { address?: string; gstin?: string | null } }) =>
    api<{ id: string; url: string; total: number }>("/api/v2/billing/checkout", { ...input, returnTo: RETURN_URL }),
  /** A plan coupon from VyapaarMate: free days start now; a percentage is for the payment step. */
  redeem: (code: string) => api<Redeemed>("/api/v2/billing/coupon", { code }),
  order: (id: string) => api<{ status: string; total: number; planName: string; failure: string | null }>(`/api/v2/billing/orders/${id}`),
  change: (plan: PlanId, cycle?: Cycle) => api<BillingSummary>("/api/v2/billing/change", { plan, cycle }),
  cancel: () => api<BillingSummary>("/api/v2/billing/cancel", {}),
  resume: () => send<BillingSummary>("/api/v2/billing/cancel", "DELETE"),
  stopAutopay: () => send<BillingSummary>("/api/v2/billing/autopay", "DELETE"),
  invoiceUrl: async (id: string) => (await api<{ url: string }>(`/api/v2/billing/invoices/${id}`)).url,
  founding: () => api<{ left: Record<string, number>; total: number; days: number }>("/api/v2/billing/founding"),
  account: () => api<GatewayAccount>("/api/v2/payments/account"),
  connect: (keys: { appId: string; secret: string }) => api<GatewayAccount>("/api/v2/payments/account", keys),
  disconnect: () => send<GatewayAccount>("/api/v2/payments/account", "DELETE"),
  payOrder: (orderId: string, key?: string | null) => api<{ id: string; url: string }>("/api/v2/payments/order", { orderId, key, returnTo: RETURN_URL }),
  orderPayment: (id: string) => api<{ status: string; total: number }>(`/api/v2/payments/order/${id}`),
  /** The order fees balance, and whether top-ups can be paid online here. */
  fees: () => api<FeeSummary>("/api/v2/billing/fees"),
  /** A balance top-up paid on the gateway's page, then back into the app. */
  topUp: (amountPaise: number) => api<{ id: string; url: string; amount: number }>("/api/v2/billing/fees", { amountPaise, returnTo: RETURN_URL }),
  topup: (id: string) => api<{ status: string; total: number; failure: string | null; balance: number | null }>(`/api/v2/billing/topups/${id}`)
};

/**
 * Opens a gateway page in the phone's browser and waits until it sends the payer back to the app
 * (or they close it). The result is then read from the server, never from the link.
 */
export async function openPayment(url: string): Promise<void> {
  await WebBrowser.openAuthSessionAsync(url, RETURN_URL);
}

/** Opens a page (onboarding, an invoice) in the phone's browser. */
export async function openPage(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url);
}

/** The shop's plan, loaded once and again after each change. */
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
  // Coming back to the screen (after paying, or a change made on another screen): read it again.
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) reload();
      seen.current = true;
    }, [reload])
  );
  return { data, error, reload };
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" });
const yearFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
const yearOf = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" });
/** "26 May" in India's time, or "26 May 2028" when it isn't this year. */
export const billingDate = (at: number | null | undefined) => (at ? (yearOf.format(at) === yearOf.format(Date.now()) ? dateFmt : yearFmt).format(at) : "");

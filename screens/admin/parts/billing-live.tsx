"use client";

import { useEffect, useState } from "react";
import { rupees } from "@/features/billing/plans";
import { toast } from "@/ui/vm";

/**
 * A09 on real data: every shop's plan, money this month, recent payments, refunds (credit notes)
 * and plans given without payment. Reads /api/v2/admin/billing (admins only).
 */

interface AdminBilling {
  totals: { free: number; growth: number; pro: number; founding: number; pastDue: number };
  mrr: number;
  thisMonth: { paid: number; count: number };
  shops: { shopId: string; name: string; plan: string; cycle: string; status: string; founding: boolean; periodEnd: number | null; renewal: string; cancelAtEnd: boolean }[];
  payments: { id: string; shopId: string; shop: string; kind: string; plan: string; total: number; method: string; status: string; failure: string | null; at: number; invoiceId: string | null; invoice: string | null; refunded: boolean; test: boolean }[];
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method: body ? "POST" : "GET", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

export function LiveBillingAdmin() {
  const [data, setData] = useState<AdminBilling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [grant, setGrant] = useState<{ shopId: string; plan: string; days: number; reason: string } | null>(null);
  useEffect(() => {
    let live = true;
    call<AdminBilling>("/api/v2/admin/billing")
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [version]);
  if (!data) return <p className={error ? "" : "muted"}>{error ?? "Loading plans and payments"}</p>;
  const refund = async (invoiceId: string, shop: string) => {
    const reason = window.prompt(`Refund ${shop}'s payment. Reason (the shop sees it on the credit note):`);
    if (!reason || reason.trim().length < 3) return;
    try {
      const r = await call<{ creditNote: { number: string } }>("/api/v2/admin/billing/refund", { invoiceId, reason: reason.trim() });
      toast(`Credit note ${r.creditNote.number} issued; the money goes back through the gateway`, { tone: "ok" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };
  const give = async () => {
    if (!grant) return;
    try {
      await call("/api/v2/admin/billing", grant);
      toast(`${grant.plan === "free" ? "Moved to Free" : `Plan given for ${grant.days} days`}`, { tone: "ok" });
      setGrant(null);
      setVersion((v) => v + 1);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };
  const stat = (label: string, value: string) => (
    <div className="panel" style={{ flex: "1 1 160px", padding: "14px" }}>
      <p className="muted" style={{ fontSize: "13px" }}>
        {label}
      </p>
      <p className="num" style={{ fontSize: "28px", lineHeight: 1.1 }}>
        {value}
      </p>
    </div>
  );
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
        {stat("Monthly revenue, before GST", rupees(data.mrr))}
        {stat("Collected this month", rupees(data.thisMonth.paid))}
        {stat("Growth / Pro", `${data.totals.growth} / ${data.totals.pro}`)}
        {stat("Founding, free months", String(data.totals.founding))}
        {stat("Free", String(data.totals.free))}
        {stat("Renewal late", String(data.totals.pastDue))}
      </div>
      <h2 className="d" style={{ fontSize: "24px", marginTop: "24px" }}>
        Payments
      </h2>
      <div className="s-scroller" style={{ marginTop: "8px" }}>
        <table className="tbl" style={{ minWidth: "760px" }}>
          <thead>
            <tr>
              <th>When</th>
              <th>Shop</th>
              <th>For</th>
              <th style={{ textAlign: "right" }}>Amount</th>
              <th>Status</th>
              <th>Invoice</th>
            </tr>
          </thead>
          <tbody>
            {data.payments.map((p) => (
              <tr key={p.id}>
                <td>{dateFmt.format(p.at)}</td>
                <td>{p.shop}</td>
                <td>
                  {p.plan}, {p.kind}
                  {p.method === "autopay" ? ", AutoPay" : ""}
                  {p.test ? ", test" : ""}
                </td>
                <td style={{ textAlign: "right" }} className="num">
                  {rupees(p.total)}
                </td>
                <td>
                  {p.status}
                  {p.failure ? `: ${p.failure}` : ""}
                </td>
                <td>
                  {p.invoice ?? "–"}
                  {p.invoiceId && !p.refunded ? (
                    <button type="button" className="btn ghost sm" style={{ marginLeft: "8px" }} onClick={() => void refund(p.invoiceId!, p.shop)}>
                      Refund
                    </button>
                  ) : p.refunded ? (
                    <span className="chip" style={{ marginLeft: "8px" }}>
                      Refunded
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="d" style={{ fontSize: "24px", marginTop: "24px" }}>
        Shops
      </h2>
      <div className="s-scroller" style={{ marginTop: "8px" }}>
        <table className="tbl" style={{ minWidth: "760px" }}>
          <thead>
            <tr>
              <th>Shop</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Period ends</th>
              <th>Renewal</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.shops.map((s) => (
              <tr key={s.shopId}>
                <td>{s.name}</td>
                <td>
                  {s.plan}
                  {s.plan !== "Free" ? `, ${s.cycle}` : ""}
                  {s.founding ? ", Founding" : ""}
                </td>
                <td>{s.status === "trialing" ? "Free months" : s.status === "past_due" ? "Renewal late" : s.cancelAtEnd ? "Ends at period end" : "Active"}</td>
                <td>{s.periodEnd ? dateFmt.format(s.periodEnd) : "–"}</td>
                <td>{s.plan === "Free" ? "–" : s.renewal === "autopay" ? "AutoPay" : "By hand"}</td>
                <td>
                  <button type="button" className="btn ghost sm" onClick={() => setGrant({ shopId: s.shopId, plan: "pro", days: 30, reason: "" })}>
                    Give a plan
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {grant && (
        <div className="slip" style={{ padding: "16px", marginTop: "16px", display: "grid", gap: "8px", maxWidth: "480px" }}>
          <b>Give a plan without payment</b>
          <label>
            Plan{" "}
            <select value={grant.plan} onChange={(e) => setGrant({ ...grant, plan: e.target.value })}>
              <option value="pro">Pro</option>
              <option value="growth">Growth</option>
              <option value="free">Free (now)</option>
            </select>
          </label>
          <label>
            Days <input type="number" min={1} max={366} value={grant.days} onChange={(e) => setGrant({ ...grant, days: Number(e.target.value) })} style={{ width: "80px" }} />
          </label>
          <label>
            Reason <input value={grant.reason} onChange={(e) => setGrant({ ...grant, reason: e.target.value })} placeholder="Pilot with the bakery association" style={{ width: "100%" }} />
          </label>
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" className="btn signal sm" onClick={() => void give()}>
              Give it
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setGrant(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

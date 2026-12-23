"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { planPrice, rupees, type Cycle, type PaidPlan } from "@/features/billing/plans";
import { useSyncEvents } from "@/features/sync/react";
import Link from "@/ui/link";
import { Inp, Pager, Seg, SEG_STYLE, Sheet, toast, usePaged } from "@/ui/vm";
import { printDocument } from "@/features/print/web";
import { planReceipt } from "@/features/print/receipt";
import { useCan } from "./can";

/**
 * A09 on real data: money from plans, payments shops made straight to us waiting for a check, plans
 * ending soon, every payment with its invoice, and recording a payment (UPI, bank transfer, cash,
 * cheque) in one sheet. Reads /api/v2/admin/billing (roles that see billing) and refreshes the moment a shop's
 * plan or payment changes anywhere (its shop row changes in the sync log).
 */

type Via = "upi" | "bank" | "cash" | "cheque";
const VIA: { id: Via; name: string }[] = [
  { id: "upi", name: "UPI" },
  { id: "bank", name: "Bank" },
  { id: "cash", name: "Cash" },
  { id: "cheque", name: "Cheque" }
];
const viaName = (v: string | null | undefined) => VIA.find((x) => x.id === v)?.name ?? (v === "manual" ? "Paid directly" : "Gateway");

interface Claim { id: string; purpose: "plan" | "fees"; shopId: string; shop: string; phone: string | null; plan: PaidPlan; cycle: Cycle; periods: number; amount: number; via: Via; ref: string; note: string | null; status: string; reason: string | null; at: number }
interface Due { shopId: string; shop: string; phone: string | null; plan: PaidPlan; planName: string; cycle: Cycle; status: string; endsAt: number; late: boolean }
interface FeesAdmin {
  thisMonth: { orders: number; customer: number; business: number };
  accounts: { shopId: string; shop: string; phone: string | null; balance: number; open: number; paused: boolean; left: number }[];
}

interface AdminBilling {
  totals: { free: number; growth: number; pro: number; founding: number; pastDue: number };
  mrr: number;
  thisMonth: { paid: number; count: number };
  shops: { shopId: string; name: string; plan: string; cycle: string; status: string; founding: boolean; periodEnd: number | null; renewal: string; cancelAtEnd: boolean }[];
  payments: { id: string; shopId: string; shop: string; kind: string; plan: string; total: number; method: string; via: string | null; ref: string | null; status: string; failure: string | null; at: number; invoiceId: string | null; invoice: string | null; refunded: boolean; test: boolean }[];
  direct?: { payee: { name: string; upi: string | null; phone: string | null }; invoicesReady?: boolean; claims: Claim[]; due: Due[] };
}

interface Draft {
  purpose: "plan" | "fees";
  shopId: string;
  plan: PaidPlan;
  cycle: Cycle;
  periods: number;
  amount: string;
  via: Via;
  ref: string;
  date: string;
  note: string;
  claimId?: string;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now());
const listTotal = (plan: PaidPlan, cycle: Cycle, periods: number) => Math.round(planPrice(plan, cycle) * periods * 1.18);

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method: body ? "POST" : "GET", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

function remindLink(phone: string | null, shop: string, plan: string, endsAt: number, upi: string | null) {
  if (!phone) return null;
  const when = dateFmt.format(endsAt);
  const text = `Namaste ${shop}. Your VyapaarMate ${plan} plan ${endsAt < Date.now() ? `ended on ${when}` : `renews on ${when}`}.${upi ? ` Pay by UPI to ${upi} and send the 12-digit UPI reference from Plan and billing in the app.` : " Pay from Plan and billing in the app."} Thank you`;
  return `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
}

const NONE: AdminBilling["payments"] = [];
type FeeAccount = FeesAdmin["accounts"][number];

/** Each shop's balance for order fees, paused and lowest first, a page at a time. */
function FeeBalances({ accounts, onTopup, onCorrect }: { accounts: FeeAccount[]; onTopup: (shopId: string) => void; onCorrect: (account: FeeAccount) => void }) {
  const can = useCan();
  const acts = can("billing.record") || can("fees.adjust");
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const list = useMemo(() => (q ? accounts.filter((a) => a.shop.toLowerCase().includes(q) || a.shopId.toLowerCase().includes(q)) : accounts), [accounts, q]);
  const paged = usePaged(list, 10, q);
  return (
    <>
      <Inp type="search" aria-label="Find a shop's balance" placeholder="Find a shop" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: 280, height: 44, marginTop: 12 }} />
      {list.length ? (
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Shop</th>
                <th style={{ textAlign: "right" }}>Balance</th>
                <th>Covers</th>
                {acts && <th />}
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((a) => (
                <tr key={a.shopId}>
                  <td>{a.shop}</td>
                  <td className="num" style={{ textAlign: "right" }}>
                    {rupees(a.balance)}
                  </td>
                  <td>{a.paused ? <span className="chip bad">Paused</span> : `${a.left} orders${a.open ? `, ${a.open} open` : ""}`}</td>
                  {acts && <td style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
                    {can("billing.record") && <button type="button" className="btn out sm" onClick={() => onTopup(a.shopId)}>
                      Record top-up
                    </button>}
                    {can("fees.adjust") && <button type="button" className="btn ghost sm" onClick={() => onCorrect(a)}>
                      Correct
                    </button>}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 8 }}>
          {q ? `No shop called ${find.trim()}` : "No balances yet"}
        </p>
      )}
      <Pager paged={paged} label="shops" />
    </>
  );
}

export function LiveBillingAdmin() {
  const can = useCan();
  const records = can("billing.record");
  const gives = can("billing.refund");
  const [data, setData] = useState<AdminBilling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [reject, setReject] = useState<{ claim: Claim; reason: string } | null>(null);
  const [grant, setGrant] = useState<{ shopId: string; plan: string; days: number; reason: string } | null>(null);
  const [find, setFind] = useState("");
  const [fees, setFees] = useState<FeesAdmin | null>(null);
  const [adjust, setAdjust] = useState<{ shopId: string; shop: string; amount: string; note: string } | null>(null);

  const load = useCallback(() => {
    call<AdminBilling>("/api/v2/admin/billing")
      .then((d) => (setData(d), setError(null)))
      .catch((e: Error) => setError(e.message));
    call<FeesAdmin>("/api/v2/admin/fees")
      .then(setFees)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    // A slow safety refresh; changes arrive live through the sync events below.
    const timer = window.setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);
  useSyncEvents((event) => {
    if (event.kind === "shop.plan" || event.kind === "shop.fees") load();
  }, [load]);

  const shops = useMemo(() => {
    const q = find.trim().toLowerCase();
    const list = data?.shops ?? [];
    return q ? list.filter((s) => s.name.toLowerCase().includes(q) || s.shopId.toLowerCase().includes(q)) : list;
  }, [data, find]);

  const paidPage = usePaged(data?.payments ?? NONE, 20);
  const shopPage = usePaged(shops, 20, find);

  if (!data) return <p className={error ? "" : "muted"}>{error ?? "Loading plans and payments"}</p>;
  const direct = data.direct ?? { payee: { name: "", upi: null, phone: null }, claims: [], due: [] };
  const openClaims = direct.claims.filter((c) => c.status === "open");

  const startTopup = (shopId: string, claim?: Claim) =>
    setDraft({ purpose: "fees", shopId, plan: "pro", cycle: "month", periods: 1, amount: String((claim?.amount ?? 60_000) / 100), via: claim?.via ?? "upi", ref: claim?.ref ?? "", date: today(), note: "", claimId: claim?.id });
  const startRecord = (shopId: string, plan: PaidPlan = "pro", cycle: Cycle = "month", claim?: Claim) =>
    claim?.purpose === "fees"
      ? startTopup(shopId, claim)
      : setDraft({
      purpose: "plan",
      shopId,
      plan: claim?.plan ?? plan,
      cycle: claim?.cycle ?? cycle,
      periods: claim?.periods ?? 1,
      amount: String((claim?.amount ?? listTotal(claim?.plan ?? plan, claim?.cycle ?? cycle, claim?.periods ?? 1)) / 100),
      via: claim?.via ?? "upi",
      ref: claim?.ref ?? "",
      date: today(),
      note: "",
      claimId: claim?.id
    });

  const save = async () => {
    if (!draft) return;
    const amountPaise = Math.round(Number(draft.amount.replace(/,/g, "")) * 100);
    if (!(amountPaise >= 100)) return toast("Enter the amount received", { tone: "bad" });
    if (draft.via === "upi" && !/^\d{12}$/.test(draft.ref.replace(/\s/g, ""))) return toast("The UPI reference is 12 digits", { tone: "bad" });
    setBusy(true);
    try {
      const receivedAt = new Date(`${draft.date}T12:00:00+05:30`).getTime();
      const r = await call<{ from: number; to: number; invoice: string | null; invoiceId: string | null; balance?: number }>("/api/v2/admin/billing/record", {
        purpose: draft.purpose,
        shopId: draft.shopId,
        plan: draft.plan,
        cycle: draft.cycle,
        periods: draft.periods,
        amountPaise,
        via: draft.via,
        ...(draft.ref.trim() ? { ref: draft.ref.replace(/\s/g, "") } : {}),
        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
        ...(Number.isFinite(receivedAt) ? { receivedAt } : {}),
        ...(draft.claimId ? { claimId: draft.claimId } : {})
      });
      const shop = data.shops.find((s) => s.shopId === draft.shopId)?.name ?? draft.shopId;
      if (draft.purpose === "fees") {
        toast(`Top-up recorded. ${shop}'s balance is ${rupees(r.balance ?? 0)}${r.invoice ? `, invoice ${r.invoice}` : ""}`, { tone: "ok", ms: 8000 });
        setDraft(null);
        load();
        return;
      }
      const receipt = planReceipt({ number: r.invoice ?? "", shop, amount: amountPaise, via: viaName(draft.via), ref: draft.ref.replace(/\s/g, ""), plan: draft.plan, cycle: draft.cycle, periods: draft.periods, from: r.from, to: r.to, receivedAt, payee: direct.payee.name });
      toast(`Recorded. ${shop} is paid until ${dateFmt.format(r.to)}${r.invoice ? `, invoice ${r.invoice}` : ""}`, {
        tone: "ok",
        ms: 10_000,
        action: { label: "Print receipt", onClick: () => void printDocument(receipt, { paper: "a4", dialog: true }) }
      });
      setDraft(null);
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };

  const refuse = async () => {
    if (!reject || reject.reason.trim().length < 3) return;
    try {
      await call(`/api/v2/admin/billing/claims/${reject.claim.id}`, { reason: reject.reason.trim() });
      toast(`${reject.claim.shop} is told`, { tone: "info" });
      setReject(null);
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };

  const refund = async (invoiceId: string, shop: string) => {
    const reason = window.prompt(`Refund ${shop}'s payment. Reason (the shop sees it on the credit note):`);
    if (!reason || reason.trim().length < 3) return;
    try {
      const r = await call<{ creditNote: { number: string } }>("/api/v2/admin/billing/refund", { invoiceId, reason: reason.trim() });
      toast(`Credit note ${r.creditNote.number} issued`, { tone: "ok" });
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };
  const openInvoice = async (invoiceId: string) => {
    try {
      const r = await call<{ url: string }>(`/api/v2/billing/invoices/${invoiceId}`);
      window.open(r.url, "_blank", "noopener");
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };
  const give = async () => {
    if (!grant) return;
    try {
      await call("/api/v2/admin/billing", grant);
      toast(grant.plan === "free" ? "Moved to Free" : `Plan given for ${grant.days} days`, { tone: "ok" });
      setGrant(null);
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    }
  };

  const stat = (label: string, value: string) => (
    <div className="panel" style={{ padding: 14 }}>
      <p className="muted" style={{ fontSize: 13 }}>
        {label}
      </p>
      <p className="num" style={{ fontSize: 28, lineHeight: 1.1 }}>
        {value}
      </p>
    </div>
  );
  const draftShop = draft ? data.shops.find((s) => s.shopId === draft.shopId) : null;
  const draftList = draft ? listTotal(draft.plan, draft.cycle, draft.periods) : 0;

  return (
    <>
      <div className="adm-tiles" style={{ marginTop: 16 }}>
        {stat("Monthly revenue, before GST", rupees(data.mrr))}
        {stat("Collected this month", rupees(data.thisMonth.paid))}
        {stat("Growth / Pro", `${data.totals.growth} / ${data.totals.pro}`)}
        {stat("Founding, free months", String(data.totals.founding))}
        {stat("Renewal late", String(data.totals.pastDue))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
        {records && <button type="button" className="btn signal" onClick={() => startRecord(data.shops[0]?.shopId ?? "")} disabled={!data.shops.length}>
          Record a payment
        </button>}
        {direct.invoicesReady === false ? (
          can("platform.company") && <Link className="btn out" href="/admin/settings#company">Add the GSTIN so shops can pay</Link>
        ) : direct.payee.upi ? (
          <span className="chip">Shops pay {direct.payee.upi}</span>
        ) : (
          can("platform.payments") && <Link className="btn out" href="/admin/settings#payee">Add a UPI ID so shops see where to pay</Link>
        )}
      </div>

      <h2 className="d" style={{ fontSize: 24, marginTop: 24 }}>
        Payments to check {openClaims.length ? `(${openClaims.length})` : ""}
      </h2>
      {openClaims.length ? (
        <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
          {openClaims.map((c) => (
            <div key={c.id} className="card" style={{ padding: "12px 14px", display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                <p>
                  <b>{c.shop}</b> paid <b className="num">{rupees(c.amount)}</b> by {viaName(c.via)}
                </p>
                <p className="muted" style={{ fontSize: 14 }}>
                  {c.purpose === "fees" ? "Order fees top-up" : `${c.plan === "pro" ? "Pro" : "Growth"}, ${c.periods} ${c.cycle}${c.periods > 1 ? "s" : ""}`}. Reference {c.ref || "not given"}. Sent {dateFmt.format(c.at)}
                  {c.note ? `. ${c.note}` : ""}
                </p>
              </div>
              {records && <button type="button" className="btn signal sm" onClick={() => startRecord(c.shopId, c.plan, c.cycle, c)}>
                Found it, record
              </button>}
              {records && <button type="button" className="btn out sm" onClick={() => setReject({ claim: c, reason: "" })}>
                Not in the bank
              </button>}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>
          Nothing to check. When a shop sends a UPI or bank reference it shows here at once
        </p>
      )}

      <h2 className="d" style={{ fontSize: 24, marginTop: 24 }}>
        Ending soon and late
      </h2>
      {direct.due.length ? (
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Shop</th>
                <th>Plan</th>
                <th>Ends</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {direct.due.map((d) => {
                const wa = remindLink(d.phone, d.shop, d.planName, d.endsAt, direct.payee.upi);
                return (
                  <tr key={d.shopId}>
                    <td>{d.shop}</td>
                    <td>
                      {d.planName}, {d.cycle}
                    </td>
                    <td>
                      <span className={`chip ${d.late ? "bad" : "wait"}`}>{d.late ? `Ended ${dateFmt.format(d.endsAt)}` : dateFmt.format(d.endsAt)}</span>
                    </td>
                    <td style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
                      {wa && (
                        <a className="btn ghost sm" href={wa} target="_blank" rel="noopener noreferrer">
                          Remind on WhatsApp
                        </a>
                      )}
                      {records && <button type="button" className="btn out sm" onClick={() => startRecord(d.shopId, d.plan, d.cycle)}>
                        Record payment
                      </button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>
          No paid plan ends in the next 10 days
        </p>
      )}

      <h2 className="d" style={{ fontSize: 24, marginTop: 24 }}>
        Order fees
      </h2>
      {fees ? (
        <>
          <p className="muted" style={{ marginTop: 6 }}>
            This month: {fees.thisMonth.orders} completed online orders, {rupees(fees.thisMonth.customer)} from customers and {rupees(fees.thisMonth.business)} from businesses
          </p>
          <FeeBalances accounts={fees.accounts} onTopup={startTopup} onCorrect={(a) => setAdjust({ shopId: a.shopId, shop: a.shop, amount: "", note: "" })} />
        </>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>
          Loading balances
        </p>
      )}

      <h2 className="d" style={{ fontSize: 24, marginTop: 24 }}>
        Payments
      </h2>
      {!data.payments.length && (
        <p className="muted" style={{ marginTop: 6 }}>
          None yet. Each plan payment and its invoice shows here
        </p>
      )}
      <div style={{ overflowX: "auto", marginTop: 8 }} hidden={!data.payments.length}>
        <table className="tbl" style={{ minWidth: 820 }}>
          <thead>
            <tr>
              <th>When</th>
              <th>Shop</th>
              <th>For</th>
              <th>How</th>
              <th style={{ textAlign: "right" }}>Amount</th>
              <th>Status</th>
              <th>Invoice</th>
            </tr>
          </thead>
          <tbody>
            {paidPage.rows.map((p) => (
              <tr key={p.id}>
                <td style={{ whiteSpace: "nowrap" }}>{dateFmt.format(p.at)}</td>
                <td>{p.shop}</td>
                <td>
                  {p.plan}, {p.kind}
                  {p.test ? ", test" : ""}
                </td>
                <td>
                  {p.via ? viaName(p.via) : p.method === "autopay" ? "AutoPay" : "Gateway"}
                  {p.via && p.ref ? <span className="muted">, {p.ref}</span> : null}
                </td>
                <td style={{ textAlign: "right" }} className="num">
                  {rupees(p.total)}
                </td>
                <td>
                  {p.status}
                  {p.failure ? `: ${p.failure}` : ""}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {p.invoiceId ? (
                    <button type="button" className="btn ghost sm" onClick={() => void openInvoice(p.invoiceId!)}>
                      {p.invoice}
                    </button>
                  ) : (
                    "–"
                  )}
                  {gives && p.invoiceId && !p.refunded ? (
                    <button type="button" className="btn ghost sm" onClick={() => void refund(p.invoiceId!, p.shop)}>
                      Refund
                    </button>
                  ) : p.refunded ? (
                    <span className="chip" style={{ marginLeft: 8 }}>
                      Refunded
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager paged={paidPage} label="payments" />

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
        <h2 className="d" style={{ fontSize: 24, flex: 1 }}>
          Shops
        </h2>
        <Inp type="search" placeholder="Find a shop" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: 280, height: 44 }} />
      </div>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table className="tbl" style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th>Shop</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Period ends</th>
              {(records || gives) && <th />}
            </tr>
          </thead>
          <tbody>
            {shopPage.rows.map((s) => (
              <tr key={s.shopId}>
                <td>{s.name}</td>
                <td>
                  {s.plan}
                  {s.plan !== "Free" ? `, ${s.cycle}` : ""}
                  {s.founding ? ", Founding" : ""}
                </td>
                <td>{s.status === "trialing" ? (s.founding ? "Free months" : "Free days") : s.status === "past_due" ? "Renewal late" : s.cancelAtEnd ? "Ends at period end" : "Active"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{s.periodEnd ? dateFmt.format(s.periodEnd) : "–"}</td>
                {(records || gives) && <td style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
                  {records && <button type="button" className="btn out sm" onClick={() => startRecord(s.shopId, s.plan === "Growth" ? "growth" : "pro", s.cycle === "year" ? "year" : "month")}>
                    Record payment
                  </button>}
                  {gives && <button type="button" className="btn ghost sm" onClick={() => setGrant({ shopId: s.shopId, plan: "pro", days: 30, reason: "" })}>
                    Give a plan
                  </button>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager paged={shopPage} label="shops" />

      <Sheet open={!!draft} onClose={() => !busy && setDraft(null)} label="Record a payment">
        {draft && (
          <div style={{ display: "grid", gap: 14 }}>
            <p className="d" style={{ fontSize: 26 }}>
              Record a payment
            </p>
            <div className="lbl">
              For
              <Seg items={["Plan", "Order fees balance"]} index={draft.purpose === "plan" ? 0 : 1} onChange={(i) => setDraft({ ...draft, purpose: i === 0 ? "plan" : "fees", amount: i === 0 ? String(listTotal(draft.plan, draft.cycle, draft.periods) / 100) : "600" })} label="For" {...SEG_STYLE} />
            </div>
            <label className="lbl">
              Shop
              <span className="inp">
                <select value={draft.shopId} onChange={(e) => setDraft({ ...draft, shopId: e.target.value, claimId: undefined })} disabled={!!draft.claimId}>
                  {data.shops.map((s) => (
                    <option key={s.shopId} value={s.shopId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </span>
              {draftShop && (
                <span className="hint">
                  Now on {draftShop.plan}
                  {draftShop.periodEnd ? `, paid until ${dateFmt.format(draftShop.periodEnd)}` : ""}. The same plan is extended from its end date
                </span>
              )}
            </label>
            {draft.purpose === "plan" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="lbl">
                Plan
                <Seg items={["Growth", "Pro"]} index={draft.plan === "growth" ? 0 : 1} onChange={(i) => { const plan = i === 0 ? "growth" : "pro"; setDraft({ ...draft, plan, amount: String(listTotal(plan, draft.cycle, draft.periods) / 100) }); }} label="Plan" {...SEG_STYLE} />
              </div>
              <div className="lbl">
                Every
                <Seg items={["Month", "Year"]} index={draft.cycle === "month" ? 0 : 1} onChange={(i) => { const cycle = i === 0 ? "month" : "year"; setDraft({ ...draft, cycle, periods: 1, amount: String(listTotal(draft.plan, cycle, 1) / 100) }); }} label="Billing period" {...SEG_STYLE} />
              </div>
            </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: draft.purpose === "plan" ? "1fr 1fr" : "1fr", gap: 12 }}>
              {draft.purpose === "plan" && (
              <label className="lbl">
                How many {draft.cycle}s
                <Inp type="number" inputMode="numeric" min={1} max={draft.cycle === "year" ? 3 : 24} value={draft.periods} onChange={(e) => { const periods = Math.max(1, Math.min(draft.cycle === "year" ? 3 : 24, Math.floor(Number(e.target.value) || 1))); setDraft({ ...draft, periods, amount: String(listTotal(draft.plan, draft.cycle, periods) / 100) }); }} />
              </label>
              )}
              <label className="lbl">
                Amount received
                <Inp inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value.replace(/[^\d.,]/g, "") })} pre={<span className="muted" style={{ marginRight: 6 }}>₹</span>} />
                <span className="hint">{draft.purpose === "plan" ? `List price with GST ${rupees(draftList)}. Less is shown as a discount` : "Added to the balance in full; the GST invoice is made for it"}</span>
              </label>
            </div>
            <div className="lbl">
              Paid by
              <Seg items={VIA.map((v) => v.name)} index={VIA.findIndex((v) => v.id === draft.via)} onChange={(i) => setDraft({ ...draft, via: VIA[i].id })} label="Paid by" {...SEG_STYLE} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label className="lbl">
                {draft.via === "upi" ? "UPI reference" : draft.via === "bank" ? "Bank reference (UTR)" : draft.via === "cheque" ? "Cheque number" : "Receipt book number, optional"}
                <Inp value={draft.ref} inputMode={draft.via === "upi" ? "numeric" : "text"} onChange={(e) => setDraft({ ...draft, ref: e.target.value })} placeholder={draft.via === "upi" ? "12 digits" : ""} />
              </label>
              <label className="lbl">
                Received on
                <Inp type="date" value={draft.date} max={today()} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              </label>
            </div>
            <label className="lbl">
              Note, for the team
              <Inp value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Collected by Ravi at the shop" />
            </label>
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} onClick={() => void save()}>
              {draft.purpose === "plan" ? "Record and send the invoice" : "Add to the balance"}
            </button>
            <p className="muted" style={{ fontSize: 13 }}>
              The shop&apos;s plan updates on their screens at once, they get a GST invoice and a message on their phone
            </p>
          </div>
        )}
      </Sheet>

      <Sheet open={!!reject} onClose={() => setReject(null)} label="Payment not found">
        {reject && (
          <div style={{ display: "grid", gap: 14 }}>
            <p className="d" style={{ fontSize: 26 }}>
              Not in the bank
            </p>
            <p style={{ fontSize: 15 }}>
              {reject.claim.shop}, {rupees(reject.claim.amount)}, reference {reject.claim.ref || "not given"}
            </p>
            <label className="lbl">
              What the owner is told
              <Inp value={reject.reason} onChange={(e) => setReject({ ...reject, reason: e.target.value })} placeholder="No payment with this reference reached our account" />
            </label>
            <button type="button" className="btn signal" disabled={reject.reason.trim().length < 3} onClick={() => void refuse()}>
              Tell the owner
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!adjust} onClose={() => setAdjust(null)} label="Correct a balance">
        {adjust && (
          <div style={{ display: "grid", gap: 14 }}>
            <p className="d" style={{ fontSize: 26 }}>
              Correct {adjust.shop}&apos;s balance
            </p>
            <label className="lbl">
              Amount, minus to take away
              <Inp inputMode="decimal" value={adjust.amount} placeholder="15 or -15" onChange={(e) => setAdjust({ ...adjust, amount: e.target.value.replace(/[^\d.-]/g, "") })} pre={<span className="muted" style={{ marginRight: 6 }}>₹</span>} />
            </label>
            <label className="lbl">
              Why, kept with the entry
              <Inp value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} placeholder="Order #118 was wrongly charged" />
            </label>
            <button
              type="button"
              className="btn signal"
              disabled={!Number(adjust.amount) || adjust.note.trim().length < 3}
              onClick={() =>
                void call("/api/v2/admin/fees", { shopId: adjust.shopId, amountPaise: Math.round(Number(adjust.amount) * 100), note: adjust.note.trim() })
                  .then(() => (toast("Balance corrected", { tone: "ok" }), setAdjust(null), load()))
                  .catch((e: Error) => toast(e.message, { tone: "bad" }))
              }
            >
              Save the correction
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!grant} onClose={() => setGrant(null)} label="Give a plan">
        {grant && (
          <div style={{ display: "grid", gap: 14 }}>
            <p className="d" style={{ fontSize: 26 }}>
              Give a plan without payment
            </p>
            <div className="lbl">
              Plan
              <Seg items={["Pro", "Growth", "Free now"]} index={["pro", "growth", "free"].indexOf(grant.plan)} onChange={(i) => setGrant({ ...grant, plan: ["pro", "growth", "free"][i] })} label="Plan" {...SEG_STYLE} />
            </div>
            <label className="lbl">
              Days
              <Inp type="number" min={1} max={366} value={grant.days} onChange={(e) => setGrant({ ...grant, days: Math.max(1, Math.min(366, Number(e.target.value) || 1)) })} />
            </label>
            <label className="lbl">
              Reason
              <Inp value={grant.reason} onChange={(e) => setGrant({ ...grant, reason: e.target.value })} placeholder="Pilot with the bakery association" />
            </label>
            <button type="button" className="btn signal" disabled={grant.reason.trim().length < 3} onClick={() => void give()}>
              Give it
            </button>
          </div>
        )}
      </Sheet>
    </>
  );
}

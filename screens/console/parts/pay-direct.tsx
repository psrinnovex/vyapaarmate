"use client";

import { useEffect, useRef, useState } from "react";
import { billing, when, type BillingSummary } from "@/features/billing/client";
import { PLAN_NAMES, rupees, type Cycle, type PaidPlan } from "@/features/billing/plans";
import { useSnapshot } from "@/features/sync/react";
import { Inp, Qr, Seg, SEG_STYLE, toast } from "@/ui/vm";
import { COUNTER_SHOP, OwnerSync } from "./live";

/**
 * Paying VyapaarMate straight from the owner's UPI app or bank, with no gateway and no fee: the
 * amount, our UPI QR and bank details, and "I've paid" with the reference. The team checks the bank
 * and records it; this card, the plan above and the invoices update the moment they do.
 */
export function PayDirect({ s, reload }: { s: BillingSummary; reload: () => void }) {
  return (
    <OwnerSync>
      <Direct s={s} reload={reload} />
    </OwnerSync>
  );
}

function Direct({ s, reload }: { s: BillingSummary; reload: () => void }) {
  const d = s.direct;
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  const [plan, setPlan] = useState<PaidPlan>(s.plan === "growth" ? "growth" : "pro");
  const [cycle, setCycle] = useState<Cycle>(s.cycle === "year" ? "year" : "month");
  const [periods, setPeriods] = useState(1);
  const [via, setVia] = useState<"upi" | "bank">("upi");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);

  // Live: the team's check lands on the shop row; the plan and invoices reload with it.
  const seen = useRef<string | null>(null);
  const live = JSON.stringify([shop?.planClaim ?? null, shop?.planEnds ?? null, shop?.plan ?? null]);
  useEffect(() => {
    if (seen.current !== null && seen.current !== live) reload();
    seen.current = live;
  }, [live, reload]);

  if (!d || (!d.payee.upi && !d.payee.bank)) return null;
  const price = d.prices.find((p) => p.plan === plan && p.cycle === cycle)?.total ?? 0;
  const amount = price * periods;
  const claim = shop?.planClaim !== undefined ? shop.planClaim : d.claim;
  const upiLink = d.payee.upi ? `upi://pay?${new URLSearchParams({ pa: d.payee.upi, pn: d.payee.name, am: (amount / 100).toFixed(2), cu: "INR", tn: `VyapaarMate ${PLAN_NAMES[plan]} ${s.shopId}` }).toString()}` : null;
  const phone = typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent);

  const send = async () => {
    const clean = ref.replace(/\s/g, "");
    if (via === "upi" && !/^\d{12}$/.test(clean)) return toast("The UPI reference is the 12-digit number in your UPI app's payment details", { tone: "bad", ms: 5000 });
    if (via === "bank" && !/^[A-Za-z0-9]{6,22}$/.test(clean)) return toast("Add the bank reference (UTR) of the transfer", { tone: "bad" });
    setBusy(true);
    try {
      await billing.claim({ plan, cycle, periods, amountPaise: amount, via, ref: clean });
      toast("Sent. The team checks the bank and your plan updates here", { tone: "ok", ms: 5000 });
      setRef("");
      reload();
    } catch (e) {
      toast((e as Error).message, { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: 16, marginTop: 16, display: "grid", gap: 14 }}>
      <div>
        <p style={{ fontWeight: 600, fontSize: 17 }}>Pay VyapaarMate directly</p>
        <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
          From your UPI app or bank, no extra fee. Send the reference and the team confirms it, usually the same day
        </p>
      </div>
      {claim?.status === "open" && (
        <div className="panel" style={{ padding: "12px 14px", fontSize: 15 }} role="status">
          <b>{rupees(claim.amount)} sent for checking</b>
          <br />
          <span className="muted" style={{ fontSize: 14 }}>
            Reference {claim.ref || "not given"}, {when(claim.at)}. This page updates when the team confirms it
          </span>
        </div>
      )}
      {claim?.status === "rejected" && (
        <div className="panel" style={{ padding: "12px 14px", fontSize: 15, background: "#fde7e7", color: "#7a1010" }} role="alert">
          <b>We couldn&apos;t find {rupees(claim.amount)}</b>
          <br />
          <span style={{ fontSize: 14 }}>
            {claim.reason ?? "No payment with that reference reached us"}. Check the reference and send it again{d.payee.phone ? `, or call ${d.payee.phone}` : ""}
          </span>
        </div>
      )}
      {claim?.status !== "open" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Seg items={["Growth", "Pro"]} index={plan === "growth" ? 0 : 1} onChange={(i) => setPlan(i === 0 ? "growth" : "pro")} label="Plan" {...SEG_STYLE} />
            <Seg items={["Monthly", "Yearly"]} index={cycle === "month" ? 0 : 1} onChange={(i) => (setCycle(i === 0 ? "month" : "year"), setPeriods(1))} label="Every" {...SEG_STYLE} />
          </div>
          {cycle === "month" && (
            <label className="lbl">
              Months
              <Seg items={["1", "3", "6", "12"]} index={[1, 3, 6, 12].indexOf(periods)} onChange={(i) => setPeriods([1, 3, 6, 12][i])} label="Months" {...SEG_STYLE} />
            </label>
          )}
          <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span>
              {PLAN_NAMES[plan]}, {periods} {cycle}
              {periods > 1 ? "s" : ""}, with GST
            </span>
            <b className="num" style={{ fontSize: 24 }}>
              {rupees(amount)}
            </b>
          </p>
          {upiLink && (
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <div style={{ width: 132, flexShrink: 0 }} role="img" aria-label={`UPI QR for ${rupees(amount)} to ${d.payee.upi}`}>
                <Qr kind="pay" value={upiLink} />
              </div>
              <div style={{ fontSize: 14, display: "grid", gap: 6 }}>
                <span>
                  Scan with any UPI app, or pay <b>{d.payee.upi}</b>
                </span>
                <span className="muted">{d.payee.name}</span>
                {phone && (
                  <a className="btn out sm" href={upiLink}>
                    Open UPI app
                  </a>
                )}
              </div>
            </div>
          )}
          {d.payee.bank && (
            <p className="muted" style={{ fontSize: 14 }} translate="no">
              Bank transfer: {d.payee.name}, account {d.payee.bank.account}, IFSC {d.payee.bank.ifsc}
              {d.payee.bank.bank ? `, ${d.payee.bank.bank}` : ""}
            </p>
          )}
          <hr className="rule" />
          <p style={{ fontWeight: 600 }}>After paying</p>
          <Seg items={["Paid by UPI", "Bank transfer"]} index={via === "upi" ? 0 : 1} onChange={(i) => setVia(i === 0 ? "upi" : "bank")} label="How you paid" {...SEG_STYLE} />
          <label className="lbl">
            {via === "upi" ? "UPI reference" : "Bank reference (UTR)"}
            <Inp value={ref} inputMode={via === "upi" ? "numeric" : "text"} placeholder={via === "upi" ? "12 digits, in the payment's details" : "From your bank's message"} onChange={(e) => setRef(e.target.value)} />
          </label>
          <button type="button" className={`btn signal${busy ? " busy" : ""}`} onClick={() => void send()}>
            I&apos;ve paid, send for checking
          </button>
        </>
      )}
    </div>
  );
}

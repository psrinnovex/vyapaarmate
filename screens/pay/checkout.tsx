"use client";

import Script from "next/script";
import { useState } from "react";
import { rupees } from "@/features/billing/plans";

/**
 * The payer's checkout page. Test gateway: pay, decline or close, exactly where a real gateway
 * would ask. Cashfree: its own page opens over this one.
 */

const shell = { maxWidth: "440px", margin: "0 auto", padding: "40px 20px 48px", minHeight: "100dvh", display: "flex", flexDirection: "column" as const, gap: "16px" };

function Summary({ payee, what, amount, sub }: { payee: string; what: string; amount: number; sub?: string }) {
  return (
    <div className="slip" style={{ padding: "20px" }}>
      <p className="muted" style={{ fontSize: "14px" }}>Paying</p>
      <p style={{ fontWeight: 600, fontSize: "17px", marginTop: "4px" }}>{payee}</p>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>{what}</p>
      <hr className="rule" style={{ margin: "16px 0" }} />
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span>Total</span>
        <b className="num" style={{ fontSize: "32px" }}>
          {rupees(amount)}
        </b>
      </p>
      {sub ? (
        <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
          {sub}
        </p>
      ) : null}
    </div>
  );
}

const CLOSED: Record<string, string> = {
  paid: "This payment is done",
  active: "This payment is done",
  failed: "This payment was declined",
  dropped: "This payment was closed without paying",
  expired: "This payment link has expired",
  cancelled: "This payment was replaced by a newer one",
  refunding: "This payment is being refunded",
  refunded: "This payment was refunded"
};

export function TestCheckout(props: { id: string; payee: string; what: string; amount: number; method: "once" | "autopay"; closed: string | null; recurring?: number; cycle?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failRenewals, setFailRenewals] = useState(false);
  const act = async (outcome: "paid" | "failed" | "dropped") => {
    if (busy) return;
    setBusy(outcome);
    setError(null);
    try {
      const res = await fetch(`/api/v2/payments/test/${props.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ outcome, failRenewals }) });
      const data = (await res.json()) as { returnUrl?: string; error?: string };
      if (!res.ok || !data.returnUrl) throw new Error(data.error ?? "Try again");
      window.location.href = data.returnUrl;
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };
  const autopay = props.method === "autopay";
  return (
    <main style={shell}>
      <p className="chip wait" style={{ alignSelf: "flex-start" }}>
        Test payment, no money moves
      </p>
      <h1 className="d" style={{ fontSize: "30px" }}>
        {autopay ? "Set up UPI AutoPay" : "Pay by UPI"}
      </h1>
      <Summary
        payee={props.payee}
        what={props.what}
        amount={props.amount}
        sub={autopay && props.recurring ? `Then ${rupees(props.recurring)} every ${props.cycle === "year" ? "year" : "month"}, after a reminder the day before. Stop it any time from Plan and billing.` : undefined}
      />
      {props.closed ? (
        <p className="panel" style={{ padding: "14px 16px" }}>
          {CLOSED[props.closed] ?? "This payment is closed"}
        </p>
      ) : (
        <>
          <p className="muted" style={{ fontSize: "14px" }}>
            This is the built-in test gateway. With Cashfree switched on, your UPI app opens here instead.
          </p>
          {autopay ? (
            <label style={{ display: "flex", gap: "12px", alignItems: "flex-start", fontSize: "15px" }}>
              <input type="checkbox" checked={failRenewals} onChange={(e) => setFailRenewals(e.target.checked)} style={{ marginTop: "4px" }} />
              <span>Decline the renewals later (to test a failed AutoPay)</span>
            </label>
          ) : null}
          <div style={{ display: "grid", gap: "8px", marginTop: "auto" }}>
            <button type="button" className={`btn signal lg${busy === "paid" ? " busy" : ""}`} onClick={() => void act("paid")}>
              {autopay ? `Approve AutoPay and pay ${rupees(props.amount)}` : `Pay ${rupees(props.amount)}`}
            </button>
            <button type="button" className={`btn out${busy === "failed" ? " busy" : ""}`} onClick={() => void act("failed")}>
              Decline, as a bank would
            </button>
            <button type="button" className="btn ghost" onClick={() => void act("dropped")}>
              Close without paying
            </button>
            {error ? (
              <p role="alert" style={{ color: "#c21f1f", fontSize: "14px" }}>
                {error}
              </p>
            ) : null}
          </div>
        </>
      )}
    </main>
  );
}

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<unknown>;
      subscriptionsCheckout: (options: { subsSessionId: string; redirectTarget: "_self" }) => Promise<unknown>;
    };
  }
}

export function CashfreeLaunch(props: { sessionId: string; flow: "payment" | "mandate"; mode: "sandbox" | "production"; payee: string; what: string; amount: number }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = () => {
    try {
      const cf = window.Cashfree?.({ mode: props.mode });
      if (!cf) throw new Error("The payment page didn't load. Check your connection and try again.");
      const started = props.flow === "mandate" ? cf.subscriptionsCheckout({ subsSessionId: props.sessionId, redirectTarget: "_self" }) : cf.checkout({ paymentSessionId: props.sessionId, redirectTarget: "_self" });
      void started.catch((e: Error) => setError(e.message));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <main style={shell}>
      <Script
        src="https://sdk.cashfree.com/js/v3/cashfree.js"
        onLoad={() => {
          setReady(true);
          open();
        }}
        onError={() => setError("The payment page didn't load. Check your connection and try again.")}
      />
      <h1 className="d" style={{ fontSize: "30px" }}>
        {props.flow === "mandate" ? "Set up UPI AutoPay" : "Pay"}
      </h1>
      <Summary payee={props.payee} what={props.what} amount={props.amount} />
      <p className="muted" style={{ fontSize: "14px" }}>
        Payments are handled by Cashfree Payments. VyapaarMate never sees your UPI PIN or card.
      </p>
      <button type="button" className={`btn signal lg${ready ? "" : " busy"}`} style={{ marginTop: "auto" }} onClick={open}>
        {ready ? "Open the payment page" : "Opening the payment page"}
      </button>
      {error ? (
        <p role="alert" style={{ color: "#c21f1f", fontSize: "14px" }}>
          {error}
        </p>
      ) : null}
    </main>
  );
}

export function TestOnboarding({ shopId, name, status }: { shopId: string; name: string; status: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (outcome: "active" | "rejected") => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v2/payments/test/${shopId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ outcome }) });
      const data = (await res.json()) as { returnUrl?: string; error?: string };
      if (!res.ok || !data.returnUrl) throw new Error(data.error ?? "Try again");
      window.location.href = data.returnUrl;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <main style={shell}>
      <p className="chip wait" style={{ alignSelf: "flex-start" }}>
        Test account, no money moves
      </p>
      <h1 className="d" style={{ fontSize: "30px" }}>
        Payment account for {name}
      </h1>
      <p style={{ fontSize: "16px" }}>
        With Cashfree, the shop gives its PAN, Aadhaar and bank account here, and Cashfree checks them. This test page skips that step.
      </p>
      {status === "active" ? (
        <p className="panel" style={{ padding: "14px 16px" }}>
          This account is already active
        </p>
      ) : (
        <div style={{ display: "grid", gap: "8px", marginTop: "auto" }}>
          <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} onClick={() => void act("active")}>
            Approve the account
          </button>
          <button type="button" className="btn out" onClick={() => void act("rejected")}>
            Reject it, as KYC would
          </button>
          {error ? (
            <p role="alert" style={{ color: "#c21f1f", fontSize: "14px" }}>
              {error}
            </p>
          ) : null}
        </div>
      )}
    </main>
  );
}

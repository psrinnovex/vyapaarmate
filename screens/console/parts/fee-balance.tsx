"use client";

import Link, { usePathname } from "@/ui/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { billing, type FeeSummary } from "@/features/billing/client";
import { BUSINESS_FEE, CUSTOMER_FEE, FEE_PER_ORDER, MIN_TOPUP, TOPUP_CHOICES, ordersLeft } from "@/features/billing/fees";
import { rupees } from "@/features/billing/plans";
import { openIn, SHOP_OUTSIDE } from "@/features/cities";
import { usePlatform } from "@/features/platform-live";
import { useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { Inp, Qr, Seg, SEG_STYLE, toast } from "@/ui/vm";
import { COUNTER_SHOP, OwnerSync } from "./live";

/**
 * The business's VyapaarMate balance for per-order fees (features/billing/fees): what is left, how
 * many online orders it covers, this month's fees, top-ups paid online (added the moment the payment
 * goes through) or by UPI or bank with the reference, and every entry. Live: the shop row carries the balance, so it changes the moment an order completes
 * or the team records a top-up.
 */
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function FeeBalance() {
  return (
    <OwnerSync>
      <Balance />
    </OwnerSync>
  );
}

function Balance() {
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  const remote = syncMode() === "remote";
  const [data, setData] = useState<FeeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topping, setTopping] = useState(false);
  const load = useCallback(() => {
    if (!remote) return;
    billing
      .fees()
      .then((d) => (setData(d), setError(null)))
      .catch((e: Error) => setError(e.message));
  }, [remote]);
  useEffect(load, [load]);
  // The shop row moves first (live); the entries follow.
  const live = JSON.stringify([shop?.fees ?? null, shop?.planClaim ?? null]);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current !== null && seen.current !== live) load();
    seen.current = live;
  }, [live, load]);

  const fees = shop?.fees ?? (data ? { balance: data.balance, open: data.open, paused: data.paused } : remote ? null : { balance: 12_000, open: 1, paused: false });
  if (!fees) return error ? <p className="muted">{error}</p> : null;
  const left = ordersLeft(fees);
  const claim = data?.claim && data.claim.purpose === "fees" ? data.claim : null;
  return (
    <section id="balance" className="card" style={{ padding: 16, marginTop: 16, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <div>
          <p style={{ fontWeight: 600 }}>VyapaarMate balance</p>
          <p className="muted" style={{ fontSize: 13 }}>
            {rupees(FEE_PER_ORDER)} per completed online order: the customer&apos;s {rupees(CUSTOMER_FEE)} handling fee you collected, and {rupees(BUSINESS_FEE)} from you. Counter bills are free
          </p>
        </div>
        <p className="num" style={{ fontSize: 30, lineHeight: 1, color: fees.paused ? "#c21f1f" : "#000" }}>
          {rupees(fees.balance)}
        </p>
      </div>
      {fees.paused ? (
        <p className="chip bad" style={{ height: "auto", padding: "10px 12px", borderRadius: 10, display: "block", fontSize: 14 }}>
          Online orders are paused until you top up. Counter bills keep working
        </p>
      ) : (
        <p style={{ fontSize: 14 }}>
          Covers about <b>{left}</b> more online {left === 1 ? "order" : "orders"}
          {fees.open ? `, after the ${fees.open} in progress` : ""}
        </p>
      )}
      {data && (
        <p className="muted" style={{ fontSize: 13 }}>
          This month: {data.thisMonth.orders} online {data.thisMonth.orders === 1 ? "order" : "orders"}, {rupees(data.thisMonth.customer + data.thisMonth.business)} in fees
        </p>
      )}
      {claim?.status === "open" ? (
        <div className="panel" style={{ padding: "10px 12px", fontSize: 14 }} role="status">
          <b>{rupees(claim.amount)} top-up sent for checking</b>, reference {claim.ref}. The balance updates here when the team confirms it
        </div>
      ) : claim?.status === "rejected" ? (
        <div className="panel" style={{ padding: "10px 12px", fontSize: 14, background: "#fde7e7", color: "#7a1010" }} role="alert">
          <b>We couldn&apos;t find the {rupees(claim.amount)} top-up.</b> {claim.reason ?? ""}
        </div>
      ) : null}
      {!topping ? (
        <button type="button" className={`btn ${fees.paused || left < 10 ? "signal" : "out"}`} onClick={() => setTopping(true)} disabled={!remote || claim?.status === "open"}>
          Top up
        </button>
      ) : (
        <TopUp payee={data?.payee ?? null} online={!!data?.online} onDone={() => (setTopping(false), load())} onCancel={() => setTopping(false)} />
      )}
      {data && data.entries.length > 0 && (
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Every entry</summary>
          <div style={{ display: "grid", marginTop: 8 }}>
            {data.entries.map((e, i) => (
              <p key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid #dfe3dc", fontSize: 14 }}>
                <span>
                  {e.kind === "order" ? `Order #${e.token}` : e.kind === "reversal" ? `Order #${e.token} given back` : e.kind === "topup" ? "Top-up" : e.kind === "welcome" ? "Welcome credit" : "Correction by VyapaarMate"}
                  {e.note ? <span className="muted">, {e.note}</span> : null}
                  <span className="muted" style={{ display: "block", fontSize: 12 }}>
                    {dateFmt.format(e.at)}
                  </span>
                </span>
                <span className="num" style={{ color: e.amount < 0 ? "#000" : "#06702a" }}>
                  {e.amount < 0 ? "−" : "+"}
                  {rupees(Math.abs(e.amount))}
                </span>
              </p>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function TopUp({ payee, online, onDone, onCancel }: { payee: FeeSummary["payee"] | null; online: boolean; onDone: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(TOPUP_CHOICES[1]);
  const [paying, setPaying] = useState(false);
  const direct = !!(payee?.upi || payee?.bank);
  if (!online && !direct) {
    return <p className="muted" style={{ fontSize: 14 }}>Top-ups open once VyapaarMate adds its payment details. Call us meanwhile{payee?.phone ? ` on ${payee.phone}` : ""}</p>;
  }
  const payOnline = async () => {
    if (paying) return;
    setPaying(true);
    try {
      const started = await billing.topUp(amount, "/console/money#balance");
      window.location.href = started.url;
    } catch (e) {
      toast((e as Error).message, { tone: "bad", ms: 6000 });
      setPaying(false);
    }
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Seg items={TOPUP_CHOICES.map((a) => rupees(a))} index={TOPUP_CHOICES.indexOf(amount)} onChange={(i) => setAmount(TOPUP_CHOICES[i])} label="Top-up amount" {...SEG_STYLE} />
      <p className="muted" style={{ fontSize: 13 }}>
        About {Math.floor(amount / FEE_PER_ORDER)} online orders. GST invoice included
      </p>
      {online ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
            <button type="button" className={`btn signal${paying ? " busy" : ""}`} onClick={() => void payOnline()}>
              Pay {rupees(amount)} online
            </button>
            <button type="button" className="btn out" onClick={onCancel}>
              Cancel
            </button>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            UPI, card or net banking. Added the moment the payment goes through
          </p>
          {direct && (
            <details>
              <summary style={{ cursor: "pointer", fontSize: 14 }}>Paid our UPI ID or bank account instead</summary>
              <div style={{ marginTop: 12 }}>
                <DirectTopUp payee={payee!} amount={amount} onDone={onDone} />
              </div>
            </details>
          )}
        </>
      ) : (
        <DirectTopUp payee={payee!} amount={amount} onDone={onDone} onCancel={onCancel} />
      )}
    </div>
  );
}

/** Paid straight to VyapaarMate's UPI ID or bank account: the owner sends the reference and the team checks it. */
function DirectTopUp({ payee, amount, onDone, onCancel }: { payee: NonNullable<FeeSummary["payee"]>; amount: number; onDone: () => void; onCancel?: () => void }) {
  const [via, setVia] = useState<"upi" | "bank">("upi");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const link = payee.upi ? `upi://pay?${new URLSearchParams({ pa: payee.upi, pn: payee.name, am: (amount / 100).toFixed(2), cu: "INR", tn: "VyapaarMate balance" }).toString()}` : null;
  const send = async () => {
    const clean = ref.replace(/\s/g, "");
    if (via === "upi" && !/^\d{12}$/.test(clean)) return toast("The UPI reference is the 12-digit number in the payment's details", { tone: "bad" });
    if (via === "bank" && !/^[A-Za-z0-9]{6,22}$/.test(clean)) return toast("Add the bank reference (UTR)", { tone: "bad" });
    if (amount < MIN_TOPUP) return toast(`The smallest top-up is ${rupees(MIN_TOPUP)}`, { tone: "bad" });
    setBusy(true);
    try {
      await billing.claim({ purpose: "fees", amountPaise: amount, via, ref: clean });
      toast("Sent. The balance updates when the team confirms it", { tone: "ok", ms: 5000 });
      onDone();
    } catch (e) {
      toast((e as Error).message, { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {link && (
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <div style={{ width: 120, flexShrink: 0 }} role="img" aria-label={`UPI QR for ${rupees(amount)}`}>
            <Qr kind="pay" value={link} />
          </div>
          <div style={{ fontSize: 14, display: "grid", gap: 6 }}>
            <span>
              Pay <b>{rupees(amount)}</b> to <b>{payee.upi}</b>
            </span>
            {typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent) && (
              <a className="btn out sm" href={link}>
                Open UPI app
              </a>
            )}
          </div>
        </div>
      )}
      {payee.bank && (
        <p className="muted" style={{ fontSize: 13 }} translate="no">
          Bank: {payee.name}, account {payee.bank.account}, IFSC {payee.bank.ifsc}
        </p>
      )}
      <Seg items={["Paid by UPI", "Bank transfer"]} index={via === "upi" ? 0 : 1} onChange={(i) => setVia(i === 0 ? "upi" : "bank")} label="How you paid" {...SEG_STYLE} />
      <label className="lbl">
        {via === "upi" ? "UPI reference" : "Bank reference (UTR)"}
        <Inp value={ref} inputMode={via === "upi" ? "numeric" : "text"} placeholder={via === "upi" ? "12 digits" : ""} onChange={(e) => setRef(e.target.value)} />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: onCancel ? "1fr 1fr" : "1fr", gap: 8 }}>
        <button type="button" className={`btn ${onCancel ? "signal" : "out"}${busy ? " busy" : ""}`} onClick={() => void send()}>
          I&apos;ve paid
        </button>
        {onCancel && (
          <button type="button" className="btn out" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/** On every console page while online orders are paused or the balance is nearly out. */
export function FeeBanner() {
  return (
    <OwnerSync>
      <Banner />
    </OwnerSync>
  );
}

function Banner() {
  const shop = useSnapshot().world.shops[COUNTER_SHOP];
  const path = usePathname();
  const { served } = usePlatform();
  const fees = shop?.fees;
  // One banner at a time: money first, then a shop that customers can't find (no pin, docs/reach.md).
  const feeNeeded = !!fees && !path.startsWith("/console/money") && (fees.paused || ordersLeft(fees) < 5);
  if (!feeNeeded) {
    if (!shop) return null;
    if (syncMode() === "remote" && shop.status === "APPROVED" && shop.geo && !openIn(served, shop.geo))
      return (
        <div className="fee-banner" role="status">
          <span>{SHOP_OUTSIDE}</span>
        </div>
      );
    if (shop.geo || path.startsWith("/console/settings")) return null;
    return (
      <div className="fee-banner" role="status">
        <span>Customers nearby can&apos;t find your shop until you set its pin</span>
        <Link className="btn signal sm" href="/console/settings#shop-pin">
          Set pin
        </Link>
      </div>
    );
  }
  if (!fees) return null;
  const left = ordersLeft(fees);
  return (
    <div className="fee-banner" role="status">
      <span>{fees.paused ? "Online orders are paused: your VyapaarMate balance is used up" : `VyapaarMate balance covers about ${left} more online orders`}</span>
      <Link className="btn signal sm" href="/console/money#balance">
        Top up
      </Link>
    </div>
  );
}

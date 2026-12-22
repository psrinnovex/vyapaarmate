"use client";

import Link, { useRouter } from "@/ui/link";
import { Fragment, useState } from "react";
import { billing, useBillingSummary, when, type BillingSummary } from "@/features/billing/client";
import { FOUNDING_PRO_MONTHLY, MONTHLY_PRICE, monthlyPrice, nextPricesLine, PLAN_NAMES, PLAN_RANK, RENEWAL_REMINDERS, type PlanId } from "@/features/billing/plans";
import { Act, Inp, Seg, toast } from "@/ui/vm";
import { inr } from "@/screens/join/parts/checks";
import { SEG_STYLE } from "@/screens/join/parts/form";
import { PayDirect } from "./pay-direct";

/**
 * Plan and billing on real data (server/billing): the plan card, what happens next, AutoPay,
 * changes, cancelling and GST invoices. The demo keeps its sample plan (plan-board.tsx).
 */

const withGst = (paise: number) => paise + Math.round(paise * 0.18);

function Loading({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" style={{ color: "#c21f1f", marginTop: "12px" }}>
      {error}
    </p>
  ) : (
    <p className="muted" style={{ marginTop: "12px" }}>
      Loading your plan
    </p>
  );
}

export function LivePlanHero() {
  const { data, error } = useBillingSummary();
  if (!data) return <Loading error={error} />;
  return <Hero s={data} />;
}

function Hero({ s }: { s: BillingSummary }) {
  const [now] = useState(() => Date.now());
  const trial = s.status === "trialing";
  const left = s.periodEnd ? Math.max(0, Math.ceil((s.periodEnd - now) / 86_400_000)) : 0;
  const used = s.periodStart && s.periodEnd ? Math.min(100, Math.max(2, Math.round(((now - s.periodStart) / (s.periodEnd - s.periodStart)) * 100))) : 0;
  const chip = trial ? (s.founding ? "Founding 100" : "On us") : s.status === "past_due" ? "Renew now" : s.cancelAtEnd ? `Ends ${when(s.periodEnd)}` : "Active";
  let line: React.ReactNode;
  if (s.plan === "free") line = "100 orders a month, owner plus 1 counter screen";
  else if (trial)
    line = (
      <>
        Free until <b>{when(s.periodEnd)}</b>. No card on file, nothing is charged.
      </>
    );
  else if (s.status === "past_due")
    line = (
      <>
        Ended on <b>{when(s.periodEnd)}</b>. Renew by <b>{when(s.graceUntil)}</b> to keep it.
      </>
    );
  else if (s.cancelAtEnd)
    line = (
      <>
        Paid until <b>{when(s.periodEnd)}</b>, then Free. No more charges.
      </>
    );
  else if (s.renewal.method === "autopay" && s.renewal.mandate === "active" && s.renewal.next)
    line = (
      <>
        {inr(s.renewal.next.total)} a {s.renewal.next.cycle} by UPI AutoPay. Next charge on <b>{when(s.renewal.next.at)}</b>
      </>
    );
  else
    line = (
      <>
        Paid until <b>{when(s.periodEnd)}</b>. We remind you {RENEWAL_REMINDERS.join(", ").replace(/, (\d+)$/, " and $1")} days before.
      </>
    );
  return (
    <div className="night" style={{ borderRadius: "16px", padding: "16px", marginTop: "12px" }}>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span key={s.plan} className="d arrive" style={{ fontSize: "26px" }}>
          {s.planName}
        </span>
        <span className="chip" style={s.status === "past_due" ? { background: "#fde7e7", color: "#c21f1f" } : { background: "#1ec926", color: "#000" }}>
          {chip}
        </span>
      </p>
      <p style={{ fontSize: "15px", marginTop: "8px" }}>{line}</p>
      {trial && (
        <>
          <div style={{ height: "6px", borderRadius: "3px", background: "#262d25", marginTop: "12px" }}>
            <div style={{ width: `${used}%`, height: "100%", borderRadius: "3px", background: "#1ec926" }}></div>
          </div>
          <p style={{ fontSize: "13px", color: "#a6ada3", marginTop: "8px" }}>{left} days left. We remind you 30, 15 and 3 days before.</p>
        </>
      )}
      {s.payments.test && <p style={{ fontSize: "13px", color: "#a6ada3", marginTop: "8px" }}>Payments are in test mode: no money moves</p>}
    </div>
  );
}

/** B50 below the card: what happens next, AutoPay, changes and invoices. */
export function LivePlanBilling() {
  const { data, error, reload } = useBillingSummary();
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  if (!data) return error ? <Loading error={error} /> : null;
  const s = data;
  const run = async (work: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      toast(done, { tone: "ok", action: undo ? { label: "Undo", onClick: () => void undo().then(reload) } : undefined });
      reload();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const renewSoon = s.periodEnd && (s.status === "past_due" || s.periodEnd - now <= 7 * 86_400_000);
  const proMonthly = s.foundingPrice ? FOUNDING_PRO_MONTHLY : monthlyPrice("pro", s.periodEnd ?? undefined);
  return (
    <>
      <PayDirect s={s} reload={reload} />
      {s.status === "trialing" && s.plan === "pro" && !s.paidAhead && (
        <>
          <p style={{ fontWeight: "600", marginTop: "16px" }}>After {when(s.periodEnd)}</p>
          <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
            <Link className="slip" style={{ padding: "12px 14px", textDecoration: "none", display: "block" }} href="/join/pay?plan=pro&from=plan" transitionTypes={["nav-forward"]}>
              <b>Keep Pro at {inr(proMonthly)} a month</b>
              <br />
              <span className="muted" style={{ fontSize: "14px" }}>
                {s.foundingPrice ? "Founding price, locked for 12 months. " : ""}
                {inr(withGst(proMonthly))} a month with GST, or {inr(proMonthly * 10)} a year. Paid from {when(s.periodEnd)}.
              </span>
            </Link>
            <div className="card" style={{ padding: "12px 14px" }}>
              <b>Or move to Free</b>
              <br />
              <span className="muted" style={{ fontSize: "14px" }}>
                Happens by itself if you do nothing. Your data and link stay.
              </span>
            </div>
          </div>
        </>
      )}
      {s.paidAhead && (
        <div className="panel" style={{ padding: "12px 14px", marginTop: "16px", fontSize: "14px" }}>
          {PLAN_NAMES[s.paidAhead.plan]} is paid from {when(s.paidAhead.from)} to {when(s.paidAhead.to)}
        </div>
      )}
      {s.plan !== "free" && s.status !== "trialing" && (
        <>
          <p style={{ fontWeight: "600", marginTop: "16px" }}>Renewal</p>
          <div className="card" style={{ padding: "12px 14px", marginTop: "8px", display: "grid", gap: "8px" }}>
            {s.cancelAtEnd ? (
              <>
                <span>
                  Moves to Free on <b>{when(s.periodEnd)}</b>
                </span>
                <button type="button" className={`btn out sm${busy ? " busy" : ""}`} style={{ justifySelf: "start" }} onClick={() => void run(billing.resume, `${s.planName} continues`)}>
                  Keep {s.planName}
                </button>
              </>
            ) : s.next && s.next.plan !== s.plan ? (
              <>
                <span>
                  Moves to {PLAN_NAMES[s.next.plan]} on <b>{when(s.periodEnd)}</b>
                </span>
                <button type="button" className={`btn out sm${busy ? " busy" : ""}`} style={{ justifySelf: "start" }} onClick={() => void run(billing.resume, `${s.planName} continues`)}>
                  Stay on {s.planName}
                </button>
              </>
            ) : s.renewal.method === "autopay" && s.renewal.mandate === "active" ? (
              <>
                <span>UPI AutoPay is on. We message you a few days before each charge.</span>
                <Act style={{ fontWeight: 600 }} onClick={() => void run(billing.stopAutopay, "AutoPay is off. We'll remind you to renew.")}>
                  Turn off AutoPay
                </Act>
              </>
            ) : (
              <>
                <span>You pay each {s.cycle} by UPI after a reminder{s.renewal.next ? `: ${inr(s.renewal.next.total)} with GST` : ""}</span>
                {renewSoon ? (
                  <Link className="btn signal sm" style={{ justifySelf: "start" }} href={`/join/pay?plan=${s.next?.plan ?? s.plan}&from=plan${(s.next?.cycle ?? s.cycle) === "year" ? "&cycle=year" : ""}`} transitionTypes={["nav-forward"]}>
                    Renew now
                  </Link>
                ) : null}
              </>
            )}
          </div>
        </>
      )}
      <CouponField planName={s.planName} reload={reload} />
      <p style={{ fontWeight: "600", marginTop: "16px" }}>Invoices</p>
      {s.invoices.length ? (
        <div style={{ marginTop: "4px" }}>
          {s.invoices.map((inv, i) => (
            <Act
              key={inv.id}
              style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "12px 0", borderBottom: i < s.invoices.length - 1 ? "1px solid #dfe3dc" : undefined, width: "100%", textAlign: "left" }}
              onClick={() =>
                void billing
                  .invoice(inv.id)
                  .then((r) => window.open(r.url, "_blank", "noopener"))
                  .catch((e: Error) => toast(e.message, { tone: "bad" }))
              }
            >
              <span>
                {inv.kind === "credit" ? "Credit note" : "Invoice"} {inv.number}
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {when(inv.issuedAt)}
                </span>
              </span>
              <b className="num">{inr(inv.total)}</b>
            </Act>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
          GST invoices appear here after each payment
        </p>
      )}
    </>
  );
}

/** A code from VyapaarMate: free days start at once; a percentage goes to the payment step for its plan. */
function CouponField({ planName, reload }: { planName: string; reload: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const use = async () => {
    const typed = code.trim();
    if (busy || !typed) return;
    setBusy(true);
    setError(null);
    try {
      const r = await billing.redeem(typed);
      if (r.kind === "days") {
        toast(`${PLAN_NAMES[r.plan]} is free until ${when(r.until)}`, { tone: "ok" });
        setCode("");
        reload();
      } else {
        router.push(`/join/pay?plan=${r.plan}&from=plan&coupon=${encodeURIComponent(r.code)}`, { transitionTypes: ["nav-forward"] });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void use();
      }}
      style={{ marginTop: "16px" }}
    >
      <label className="lbl" style={{ marginTop: 0 }}>
        Have a code from VyapaarMate
        <span style={{ display: "flex", gap: "8px" }}>
          <Inp value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} placeholder="Like GROW20" aria-describedby="coupon-note" style={{ flex: 1 }} />
          <button type="submit" className={`btn out${busy ? " busy" : ""}`}>Use code</button>
        </span>
      </label>
      <p id="coupon-note" className={error ? undefined : "muted"} role={error ? "alert" : undefined} style={{ fontSize: "14px", marginTop: "4px", color: error ? "#c21f1f" : undefined }}>
        {error ?? (planName === "Free" ? "Free days start now; a discount applies when you pay" : "A discount applies when you start or move up to a plan")}
      </p>
    </form>
  );
}

/** B60 on real data: plans with prices; moving up is paid now, moving down waits for the period end. */
export function LiveChangePlan() {
  const { data, error, reload } = useBillingSummary();
  const router = useRouter();
  const [cycle, setCycle] = useState(0);
  const [busy, setBusy] = useState<PlanId | null>(null);
  if (!data) return <Loading error={error} />;
  const s = data;
  const yearly = cycle === 1;
  const per = yearly ? "a year" : "a month";
  const price = (plan: "growth" | "pro") => (plan === "pro" && s.foundingPrice ? FOUNDING_PRO_MONTHLY : MONTHLY_PRICE[plan]) * (yearly ? 10 : 1);
  const moveDown = async (plan: PlanId) => {
    setBusy(plan);
    try {
      await billing.change(plan, yearly ? "year" : "month");
      toast(`You move to ${PLAN_NAMES[plan]} on ${when(s.periodEnd)}`, { tone: "ok", action: { label: "Undo", onClick: () => void billing.resume().then(reload) } });
      router.push("/console/settings/plan", { transitionTypes: ["nav-back"] });
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(null);
    }
  };
  const card = (plan: PlanId, blurb: string) => {
    const current = s.plan === plan && (plan === "free" || s.cycle === (yearly ? "year" : "month") || s.status === "trialing");
    const up = plan !== "free" && (s.plan === "free" || s.status === "trialing" || PLAN_RANK[plan] > PLAN_RANK[s.plan] || (plan === s.plan && s.cycle === "month" && yearly));
    return (
      <div className={current ? "slip" : "card"} style={{ padding: "14px", marginTop: "12px" }} key={plan}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <b className="d" style={{ fontSize: "22px" }}>
            {PLAN_NAMES[plan]}
          </b>
          {current ? (
            <span className="chip ok">{s.status === "trialing" ? `Current, free till ${when(s.periodEnd)}` : "Current"}</span>
          ) : (
            <b key={cycle} className="num flash" style={{ fontSize: "22px" }}>
              {plan === "free" ? "₹0" : inr(price(plan))}
              {plan !== "free" && (
                <span className="muted" style={{ fontSize: "14px", fontWeight: 500 }}>
                  {" "}
                  {per}
                </span>
              )}
            </b>
          )}
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          {blurb}
        </p>
        {!current &&
          (plan === "free" ? (
            <Link className="btn out sm" style={{ marginTop: "12px" }} href="/console/settings/plan/cancel" transitionTypes={["nav-forward"]}>
              Move to Free
            </Link>
          ) : up ? (
            <Link className="btn out sm" style={{ marginTop: "12px" }} href={`/join/pay?plan=${plan}&from=plan${yearly ? "&cycle=year" : ""}`} transitionTypes={["nav-forward"]}>
              Move to {PLAN_NAMES[plan]}
            </Link>
          ) : (
            <button type="button" className={`btn out sm${busy === plan ? " busy" : ""}`} style={{ marginTop: "12px" }} onClick={() => void moveDown(plan)}>
              Move to {PLAN_NAMES[plan]} on {when(s.periodEnd)}
            </button>
          ))}
      </div>
    );
  };
  return (
    <>
      <Seg label="Billing period" index={cycle} onChange={setCycle} style={SEG_STYLE.wrap} onStyle={SEG_STYLE.on} offStyle={SEG_STYLE.off} items={[<Fragment key={0}>Monthly</Fragment>, <Fragment key={1}>Yearly, 2 months free</Fragment>]} />
      {card("pro", `Unlimited orders, 10 staff phones, up to 10 businesses, payments checked automatically${s.foundingPrice ? ". Founding price, locked for 12 months" : ""}`)}
      {card("growth", "1,500 orders a month, 3 staff phones, up to 3 businesses, offer codes, GST invoices, the Mitra daily plan")}
      {card("free", "100 orders a month, 1 business, owner plus 1 counter screen, Mitra weekly. Staff phones stop working")}
      {nextPricesLine() && (
        <p className="muted" style={{ fontSize: "14px", marginTop: "12px" }}>
          {nextPricesLine()}
        </p>
      )}
    </>
  );
}

/** B61 on real data: stop renewing; the plan stays until the period ends. */
export function LiveCancel() {
  const { data, error, reload } = useBillingSummary();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;
  const s = data;
  const trial = s.status === "trialing";
  const done = async (cancel: boolean) => {
    if (cancel) {
      setBusy(true);
      try {
        await billing.cancel();
        toast(`You move to Free on ${when(s.periodEnd)}`, { tone: "ok", action: { label: "Undo", onClick: () => void billing.resume().then(reload) } });
      } catch (e) {
        toast((e as Error).message, { tone: "bad" });
        setBusy(false);
        return;
      }
    }
    router.push("/console/settings/plan", { transitionTypes: ["nav-back"] });
  };
  if (s.plan === "free")
    return (
      <p className="d" style={{ fontSize: "26px" }}>
        You&apos;re on Free
      </p>
    );
  return (
    <>
      <p className="d" style={{ fontSize: "26px" }}>
        Cancel {s.planName}?
      </p>
      <p style={{ fontSize: "16px", marginTop: "8px" }}>
        Two taps, no calls. You move to Free on <b>{when(s.periodEnd)}</b>, {trial ? "when your free period ends. Nothing is charged before then." : "when this period ends. No refund for the days left, and no more charges."}
      </p>
      <p style={{ fontWeight: "600", marginTop: "16px" }}>What changes on Free</p>
      <ul style={{ margin: "8px 0 0", paddingLeft: "20px", fontSize: "15px", display: "grid", gap: "4px" }}>
        <li>100 orders a month; customers can still order after that</li>
        <li>Staff phones stop working; the counter screen stays</li>
        <li>Offer codes and reminders to regulars stop</li>
      </ul>
      {s.renewal.method === "autopay" && s.renewal.mandate === "active" && (
        <div className="panel" style={{ padding: "12px 14px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
          Your UPI AutoPay mandate is cancelled too
        </div>
      )}
      <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
        <button type="button" className={`btn danger lg${busy ? " busy" : ""}`} onClick={() => void done(true)}>
          {trial ? "Move to Free when it ends" : `Cancel at the end of this ${s.cycle}`}
        </button>
        <button type="button" className="btn out lg" onClick={() => void done(false)} data-autofocus>
          Keep {s.planName}
        </button>
      </div>
    </>
  );
}

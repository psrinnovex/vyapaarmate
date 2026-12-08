"use client";

import "@/screens/join/parts/forms.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { Act, Seg, toast } from "@/ui/vm";
import { inr } from "@/screens/join/parts/checks";
import { SEG_STYLE } from "@/screens/join/parts/form";
import { dayMonth, planStore, priceFor, PLAN_NAMES } from "@/screens/join/parts/plan-store";
import { syncMode } from "@/features/sync/runtime";
import { LiveCancel, LiveChangePlan, LivePlanBilling, LivePlanHero } from "./plan-live";

const FOUNDING_END = Date.parse("2027-05-26T00:00:00+05:30");
const FOUNDING_START = Date.parse("2026-11-26T00:00:00+05:30");

/** B50: the plan card on the night stage, from the shop's current plan. */
function DemoPlanHero() {
  const plan = planStore.use();
  const [now] = useState(() => Date.now());
  const founding = plan.current === "pro-founding";
  const left = Math.max(0, Math.ceil((FOUNDING_END - now) / 86_400_000));
  const used = Math.min(100, Math.max(2, Math.round(((now - FOUNDING_START) / (FOUNDING_END - FOUNDING_START)) * 100)));
  const price = plan.current === "growth" || plan.current === "pro" ? priceFor(plan.current, plan.cycle === "year" ? 1 : 0) : null;
  return (
    <div className="night" style={{ borderRadius: "16px", padding: "16px", marginTop: "10px" }}>
      <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span key={plan.current} className="d arrive" style={{ fontSize: "26px" }}>
          {PLAN_NAMES[plan.current]}
        </span>
        <span className="chip" style={{ background: "#1ec926", color: "#000" }}>
          {founding ? "Founding 100" : plan.after === "free" ? "Ends soon" : "Active"}
        </span>
      </p>
      <p style={{ fontSize: "15px", marginTop: "6px" }}>
        {founding ? (
          <>
            Free until <b>{plan.freeUntil}</b>. No card on file, nothing will be charged.
          </>
        ) : price && plan.nextCharge ? (
          plan.after === "free" ? (
            <>
              Paid until <b>{dayMonth(plan.nextCharge)}</b>, then Free. No more charges.
            </>
          ) : (
            <>
              {inr(price.total)} a {plan.cycle} by UPI AutoPay. Next charge on <b>{dayMonth(plan.nextCharge)}</b>.
            </>
          )
        ) : (
          <>100 orders a month, owner plus 1 counter screen.</>
        )}
      </p>
      {founding && (
        <>
          <div style={{ height: "6px", borderRadius: "3px", background: "#262d25", marginTop: "12px" }}>
            <div style={{ width: `${used}%`, height: "100%", borderRadius: "3px", background: "#1ec926" }}></div>
          </div>
          <p style={{ fontSize: "13px", color: "#a6ada3", marginTop: "6px" }}>
            {left} days left. We remind you 30, 15 and 3 days before.{plan.after === "free" ? " Then you move to Free." : ""}
          </p>
        </>
      )}
    </div>
  );
}

/** B50: what happens after the free period: keep Pro (pay) or move to Free (chosen here, with Undo). */
function DemoAfterChoice() {
  const plan = planStore.use();
  const free = plan.after === "free";
  return (
    <>
      <Link className={free ? "card" : "slip"} style={{ padding: "12px 14px", textDecoration: "none", display: "block" }} href="/join/pay?plan=pro&from=plan" transitionTypes={["nav-forward"]}>
        <b>Keep Pro at ₹299 a month</b>
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          Locked for 12 months: ₹352.82 a month with GST, or ₹2,990 a year (₹3,528.20 with GST). Mitra keeps what it learned.
        </span>
      </Link>
      <Act
        className={free ? "slip" : "card"}
        style={{ padding: "12px 14px", textDecoration: "none", display: "block" }}
        aria-pressed={free}
        onClick={() => {
          if (free) return;
          planStore.set({ after: "free" });
          toast(`You'll move to Free on ${plan.freeUntil}. Nothing changes until then.`, { tone: "ok", action: { label: "Undo", onClick: () => planStore.set({ after: "keep" }) } });
        }}
      >
        <b>Move to Free</b> {free && <span className="chip ok">Chosen</span>}
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          Happens by itself if you do nothing. Your data and link stay.
        </span>
      </Act>
    </>
  );
}

/** B60: plans with the monthly/yearly switch; prices follow the choice. */
function DemoChangePlanCards() {
  const plan = planStore.use();
  const [cycle, setCycle] = useState(0);
  const growth = priceFor("growth", cycle);
  const per = cycle === 1 ? "a year" : "a month";
  const current = (key: "pro" | "growth" | "free") => (key === "pro" ? plan.current === "pro" || plan.current === "pro-founding" : plan.current === key);
  const chip = plan.current === "pro-founding" ? `Current, free till ${plan.freeUntil.replace(/ \d{4}$/, "")}` : "Current";
  return (
    <>
      <Seg label="Billing period" index={cycle} onChange={setCycle} style={SEG_STYLE.wrap} onStyle={SEG_STYLE.on} offStyle={SEG_STYLE.off} items={[<Fragment key={0}>Monthly</Fragment>, <Fragment key={1}>Yearly, 2 months free</Fragment>]} />
      <div className={current("pro") ? "slip" : "card"} style={{ padding: "14px", marginTop: "12px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <b className="d" style={{ fontSize: "22px" }}>
            Pro
          </b>
          {current("pro") ? (
            <span className="chip ok">{chip}</span>
          ) : (
            <b className="num" style={{ fontSize: "22px" }}>
              {inr(priceFor("pro", cycle).base)}
            </b>
          )}
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          Unlimited orders, 10 staff phones, Cashfree auto-confirm
        </p>
        {!current("pro") && (
          <Link className="btn out sm" style={{ marginTop: "10px" }} href="/join/pay?plan=pro&from=plan" transitionTypes={["nav-forward"]}>
            Move to Pro
          </Link>
        )}
      </div>
      <div className={current("growth") ? "slip" : "card"} style={{ padding: "14px", marginTop: "10px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <b className="d" style={{ fontSize: "22px" }}>
            Growth
          </b>
          {current("growth") ? (
            <span className="chip ok">Current</span>
          ) : (
            <b key={cycle} className="num flash" style={{ fontSize: "22px" }}>
              {inr(growth.base)}
              <span className="muted" style={{ fontSize: "14px", fontWeight: 500 }}>
                {" "}
                {per}
              </span>
            </b>
          )}
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          1,500 orders, 3 staff phones, the Mitra daily plan. You have 4 staff phones: pick 3 to keep. Price tests and the regulars list stop.
        </p>
        {!current("growth") && (
          <Link className="btn out sm" style={{ marginTop: "10px" }} href={`/join/pay?plan=growth&from=plan${cycle ? "&cycle=year" : ""}`} transitionTypes={["nav-forward"]}>
            Move to Growth
          </Link>
        )}
      </div>
      <div className={current("free") ? "slip" : "card"} style={{ padding: "14px", marginTop: "10px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <b className="d" style={{ fontSize: "22px" }}>
            Free
          </b>
          {current("free") ? (
            <span className="chip ok">Current</span>
          ) : (
            <b className="num" style={{ fontSize: "22px" }}>
              ₹0
            </b>
          )}
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          100 orders a month, owner plus 1 counter screen, Mitra weekly. Staff phones stop working.
        </p>
        {!current("free") && (
          <Link className="btn out sm" style={{ marginTop: "10px" }} href="/console/settings/plan/cancel" transitionTypes={["nav-forward"]}>
            Move to Free
          </Link>
        )}
      </div>
    </>
  );
}

/** B61: the words and the two buttons of the cancel sheet, for whichever plan is current. */
function DemoCancelPlan() {
  const plan = planStore.use();
  const router = useRouter();
  const name = PLAN_NAMES[plan.current];
  const when = plan.current === "pro-founding" ? plan.freeUntil : plan.nextCharge ? dayMonth(plan.nextCharge) : "26 December";
  const ends = plan.current === "pro-founding" ? "when your free period ends" : "when this month ends";
  const done = (cancel: boolean) => {
    if (cancel) {
      const before = plan.after;
      planStore.set({ after: "free" });
      toast(`You move to Free on ${when}`, { tone: "ok", action: { label: "Undo", onClick: () => planStore.set({ after: before }) } });
    }
    router.push("/console/settings/plan", { transitionTypes: ["nav-back"] });
  };
  return (
    <>
      <p className="d" style={{ fontSize: "26px" }}>
        Cancel {name}?
      </p>
      <p style={{ fontSize: "16px", marginTop: "8px" }}>
        Two taps, no calls. You move to Free on <b>{when}</b>, {ends}. {plan.current === "pro-founding" ? "Nothing is charged before then." : "No refund for the days left, and no more charges."}
      </p>
      <p style={{ fontWeight: "600", marginTop: "14px" }}>What changes on Free</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "15px", display: "grid", gap: "4px" }}>
        <li>100 orders a month; after that, customers see &quot;ordering paused&quot;</li>
        <li>Staff phones stop working; the counter screen stays</li>
        <li>WhatsApp updates go from your phone by hand</li>
      </ul>
      {plan.current !== "pro-founding" && (
        <div className="panel" style={{ padding: "12px 14px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
          Your UPI AutoPay mandate is cancelled too. You&apos;ll get an email to confirm.
        </div>
      )}
      <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
        <button type="button" className="btn danger lg" onClick={() => done(true)}>
          {plan.current === "pro-founding" ? "Move to Free when it ends" : "Cancel at end of month"}
        </button>
        <button type="button" className="btn out lg" onClick={() => done(false)} data-autofocus>
          Keep {name}
        </button>
      </div>
    </>
  );
}

/* Real data uses the billing API (plan-live.tsx); the demo keeps its sample plan. */
const live = () => syncMode() === "remote";
export const PlanHero = () => (live() ? <LivePlanHero /> : <DemoPlanHero />);
export const AfterChoice = () => (live() ? null : <DemoAfterChoice />);
export const ChangePlanCards = () => (live() ? <LiveChangePlan /> : <DemoChangePlanCards />);
export const CancelPlan = () => (live() ? <LiveCancel /> : <DemoCancelPlan />);
/** B50 on real data: renewal, AutoPay and invoices (the demo shows its sample usage instead). */
export const PlanBilling = () => (live() ? <LivePlanBilling /> : null);

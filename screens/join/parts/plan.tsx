"use client";

import { Fragment, useEffect, useState } from "react";
import { Act, Icon, PhoneScreen, toast } from "@/ui/vm";
import { inr, istDate, istTime } from "./checks";
import { ChoiceCards, Field, FormProvider, SegField } from "./form";
import { joinStore, TitleHead, useJoinForm, useStepNav } from "./join";
import { pdfFromLines, download } from "./pdf";
import { addPeriod, dayMonth, planStore, priceFor } from "./plan-store";

const PLAN_LABEL = { growth: "Growth", pro: "Pro" } as const;

/** B07: Founding 100 Pro, Free or Growth; Growth goes on to payment. */
export function PlanStep() {
  const { data, form } = useJoinForm();
  const go = useStepNav();
  const label = data.plan === "growth" ? "Continue to payment" : data.plan === "free" ? "Start on Free" : "Start Pro free";
  const submit = () => {
    if (!form.validateAll()) return;
    if (data.plan === "growth") {
      joinStore.set({ payPlan: "growth", returnTo: null });
      go("/join/pay");
    } else go("/join/agreements");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="48px 18px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={submit}>
              {label}
            </button>
          </div>
        }
      >
        <TitleHead back="/join/documents" title="Choose a plan" step={7} />
        <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
          Prices per shop, before 18% GST. 0% commission.
        </p>
        <div className="night" style={{ borderRadius: "14px", padding: "12px 14px", marginTop: "12px", display: "flex", gap: "10px", alignItems: "center" }}>
          <span className="live still"></span>
          <span style={{ fontSize: "14px", lineHeight: "1.4" }}>
            <b>You&apos;re in the Founding 100.</b> Pro is free for 6 months, no card. Then Free, unless you choose to stay.
          </span>
        </div>
        <ChoiceCards
          name="plan"
          label="Plan"
          defaultValue="pro"
          options={[
            { value: "pro", title: <b>Pro, free for 6 months</b>, sub: "Unlimited orders, 10 staff phones, auto-confirmed payments, full Mitra" },
            {
              value: "free",
              title: (
                <>
                  <b>Free</b>, ₹0
                </>
              ),
              sub: "100 orders a month, owner plus 1 counter screen, Mitra weekly"
            },
            {
              value: "growth",
              title: (
                <>
                  <b>Growth</b>, ₹199 a month
                </>
              ),
              sub: "1,500 orders, 3 staff phones, Mitra daily plan"
            }
          ]}
        />
        <p style={{ fontWeight: "600", marginTop: "12px" }}>For our invoice to you</p>
        <Field name="billingAddress" label="Billing address" check="addressWithPin" type="text" autoComplete="street-address" labelStyle={{ marginTop: "6px" }} style={{ height: "44px", gap: "8px" }} />
        <Field name="billingGstin" label="GSTIN (optional)" check="gstinOptional" placeholder="Add to claim input tax credit" type="text" transform="upper" maxLength={15} labelStyle={{ marginTop: "10px" }} style={{ height: "44px", gap: "8px" }} />
      </PhoneScreen>
    </FormProvider>
  );
}

/** B08: simulated UPI payment for Growth (or Pro, from the console). No money moves. */
export function PayStep() {
  const { data, form } = useJoinForm();
  const go = useStepNav();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const plan = q.get("plan") === "pro" ? "pro" : q.get("plan") === "growth" ? "growth" : null;
    const from = q.get("from") === "plan" ? "/console/settings/plan" : null;
    if (plan || from) joinStore.set((cur) => ({ payPlan: plan ?? cur.payPlan, returnTo: from ?? cur.returnTo, cycle: q.get("cycle") === "year" ? 1 : cur.cycle }));
  }, []);
  const plan = data.payPlan;
  const price = priceFor(plan, data.cycle);
  const cycle = data.cycle === 1 ? "year" : "month";
  const pay = () => {
    if (busy) return;
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      const fail = joinStore.get().payFailNext;
      if (fail) {
        joinStore.set({ payFailNext: false, failReason: data.payMethod === "autopay" ? "AutoPay mandate declined" : "Payment declined by your bank", payment: null });
        go("/join/pay/failed");
        return;
      }
      const at = Date.now();
      const payment = { plan, amount: price.total, cycle, method: data.payMethod, at, ref: String(433900000000 + (at % 99999999)), invoice: `PSHR/26-27/0${1800 + (at % 199)}` } as const;
      joinStore.set({ payment, plan: plan === "growth" ? "growth" : joinStore.get().plan });
      if (joinStore.get().returnTo) planStore.set({ current: plan, cycle, after: "keep", paidAt: at, nextCharge: addPeriod(at, cycle) });
      go("/join/pay/done");
    }, 1800);
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="48px 20px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%" }} data-submit onClick={pay} aria-live="polite">
              {busy ? "Approve it in your UPI app" : `Pay ${inr(price.total)}`}
            </button>
            <p className="muted" style={{ fontSize: "13px", textAlign: "center" }}>
              {data.payFailNext ? (
                <>
                  Demo: this payment will be declined.{" "}
                  <Act style={{ fontWeight: 600 }} onClick={() => joinStore.set({ payFailNext: false })}>
                    Let it go through
                  </Act>
                </>
              ) : (
                <>
                  Demo payment, no money moves.{" "}
                  <Act style={{ fontWeight: 600 }} onClick={() => joinStore.set({ payFailNext: true })}>
                    Try a declined one
                  </Act>
                </>
              )}
            </p>
          </div>
        }
      >
        <TitleHead back={data.returnTo ? "/console/settings/plan/change" : "/join/plan"} title={`Pay for ${PLAN_LABEL[plan]}`} />
        <SegField name="cycle" label="Billing period" items={[<Fragment key={0}>Monthly</Fragment>, <Fragment key={1}>Yearly, 2 months free</Fragment>]} />
        <div className="slip" style={{ padding: "16px", marginTop: "14px" }}>
          <div style={{ marginTop: "0px", fontSize: "15px" }}>
            <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
              <span className="muted">
                {PLAN_LABEL[plan]}, 1 {cycle}
              </span>
              <span style={{ textAlign: "right" }}>{inr(price.base).replace(/^(₹[\d,]+)$/, "$1.00")}</span>
            </p>
            <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
              <span className="muted">GST 18%</span>
              <span style={{ textAlign: "right" }}>{inr(price.gst)}</span>
            </p>
          </div>
          <hr className="rule" style={{ margin: "8px 0" }} />
          <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <b>Total</b>
            <b key={price.total} className="num flash" style={{ fontSize: "30px" }}>
              {inr(price.total)}
            </b>
          </p>
        </div>
        <p style={{ fontWeight: "600", marginTop: "18px" }}>How to pay</p>
        <ChoiceCards
          name="payMethod"
          label="How to pay"
          defaultValue="autopay"
          firstMargin="8px"
          options={[
            { value: "autopay", title: <b>UPI AutoPay</b>, sub: "Approve once in your UPI app. We message you 24 hours before each charge; cancel any time." },
            { value: "once", title: <b>Pay once by UPI</b>, sub: `We remind you before the next ${cycle}` }
          ]}
        />
        <p className="muted" style={{ fontSize: "13px", marginTop: "12px" }}>
          Billed by PSHR INNOVEX PRIVATE LIMITED. GST invoice by email.
        </p>
      </PhoneScreen>
    </FormProvider>
  );
}

function invoicePdf(d: ReturnType<typeof joinStore.get>) {
  const p = d.payment;
  if (!p) return;
  const base = Math.round(p.amount / 1.18);
  const blob = pdfFromLines([
    { text: "PSHR INNOVEX PRIVATE LIMITED", size: 16, bold: true },
    { text: "Tax invoice (demo, not a real invoice)", size: 11 },
    { text: `Invoice ${p.invoice}`, bold: true, gap: 18 },
    { text: `Date ${istDate(p.at)}, ${istTime(p.at)}` },
    { text: `Billed to ${d.shopName}`, gap: 14, bold: true },
    { text: d.billingAddress },
    ...(d.billingGstin ? [{ text: `GSTIN ${d.billingGstin}` }] : []),
    { text: `VyapaarMate ${PLAN_LABEL[p.plan]}, 1 ${p.cycle} (SAC 998314)`, gap: 18 },
    { text: `Taxable value  Rs. ${(base / 100).toFixed(2)}` },
    { text: `GST 18%  Rs. ${((p.amount - base) / 100).toFixed(2)}` },
    { text: `Total paid  Rs. ${(p.amount / 100).toFixed(2)}`, bold: true },
    { text: `Paid by ${p.method === "autopay" ? "UPI AutoPay" : "UPI"}, ref ${p.ref}`, gap: 14 }
  ]);
  download(blob, `${p.invoice.replace(/\//g, "-")}.pdf`);
}

/** B08b: paid. */
export function PaidStep() {
  const d = joinStore.use();
  const go = useStepNav();
  const p = d.payment;
  const plan = p?.plan ?? d.payPlan;
  const amount = p ? inr(p.amount) : inr(priceFor("growth", 0).total);
  const next = p ? addPeriod(p.at, p.cycle) : null;
  const back = d.returnTo;
  return (
    <PhoneScreen
      area="join"
      pad="96px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button
            type="button"
            className="btn signal lg"
            style={{ width: "100%" }}
            data-submit
            onClick={() => {
              if (back) joinStore.set({ returnTo: null });
              go(back ?? "/join/agreements");
            }}
          >
            {back ? "Back to plan and billing" : "Continue to agreements"}
          </button>
        </div>
      }
    >
      <span className="arrive" style={{ width: "64px", height: "64px", borderRadius: "50%", background: "#1ec926", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="check" size={32} />
      </span>
      <h1 className="d" style={{ fontSize: "38px", marginTop: "20px" }}>
        You&apos;re on {PLAN_LABEL[plan]}
      </h1>
      <p style={{ fontSize: "16px", marginTop: "10px" }}>
        {amount} paid by {p?.method === "once" ? "UPI" : "UPI AutoPay"}.{" "}
        {p?.method === "once" ? `We'll remind you before ${next ? dayMonth(next) : "the next month"}.` : `Next charge ${amount} on ${next ? dayMonth(next) : "26 December"}; we'll message you the day before.`}
      </p>
      <div className="card" style={{ padding: "14px", marginTop: "18px" }}>
        <div style={{ marginTop: "0px", fontSize: "15px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
            <span className="muted">Invoice</span>
            <span style={{ textAlign: "right" }}>{p?.invoice ?? "PSHR/26-27/01842"}</span>
          </p>
          <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
            <span className="muted">Paid</span>
            <span style={{ textAlign: "right" }}>{p ? `${istDate(p.at)}, ${istTime(p.at)}` : "26 Nov 2026, 2:14 pm"}</span>
          </p>
          <p style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
            <span className="muted">UPI ref</span>
            <span style={{ textAlign: "right" }}>{p?.ref ?? "433901772654"}</span>
          </p>
        </div>
      </div>
      <button
        className="btn out sm"
        style={{ width: "100%", marginTop: "12px" }}
        type="button"
        onClick={() => {
          if (p) invoicePdf(d);
          else toast("Pay first; the invoice comes with the payment", { tone: "info" });
        }}
      >
        <Icon name="download" size={18} />
        GST invoice (PDF)
      </button>
    </PhoneScreen>
  );
}

/** B08c: declined. Nothing was charged; the shop stays on Free. */
export function FailedStep() {
  const d = joinStore.use();
  const go = useStepNav();
  const back = d.returnTo;
  return (
    <PhoneScreen
      area="join"
      pad="96px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={() => go("/join/pay")}>
            Try again
          </button>
          <button
            type="button"
            className="btn ghost sm"
            style={{ width: "100%" }}
            onClick={() => {
              if (back) {
                joinStore.set({ returnTo: null });
                go(back);
              } else {
                joinStore.set({ plan: "free" });
                toast("You're on Free. Change plan any time.", { tone: "info" });
                go("/join/agreements");
              }
            }}
          >
            {back ? "Keep my current plan" : "Stay on Free for now"}
          </button>
        </div>
      }
    >
      <span className="arrive" style={{ width: "64px", height: "64px", borderRadius: "50%", background: "#fde7e7", color: "#c21f1f", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="close" size={30} />
      </span>
      <h1 className="d" style={{ fontSize: "34px", marginTop: "20px" }}>
        The payment didn&apos;t go through
      </h1>
      <p style={{ fontSize: "16px", marginTop: "10px" }}>
        Your UPI app said: <b>{d.failReason || "AutoPay mandate declined"}</b>. Nothing was charged.
      </p>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "18px", fontSize: "14px", lineHeight: "1.5" }}>
        Your shop keeps working on Free while you sort this out. Orders, menu and customers are all kept.
      </div>
      <p style={{ fontWeight: "600", marginTop: "16px" }}>Try</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "15px", display: "grid", gap: "4px" }}>
        <li>A different UPI app or bank account</li>
        <li>Pay once by UPI instead of AutoPay</li>
      </ul>
    </PhoneScreen>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import { Icon, Inp, Seg, SEG_STYLE, Switch, toast } from "@/ui/vm";
import { PLAN_NAMES } from "@/features/billing/plans";
import { useNow, useSnapshot } from "@/features/sync/react";
import { couponPattern, istDay, type Coupon, type CouponPlan } from "@/features/sync/model";
import { useAct, useCan } from "./can";
import { Confirm, Num, Row, Rows } from "./kit";
import { useReady } from "./live";

type Field = "code" | "value" | "limit" | "ends";

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const dayLabel = (day: string) => dayFmt.format(Date.parse(`${day}T12:00:00+05:30`));

/** What a code gives, in words. */
export function couponGives(c: Pick<Coupon, "kind" | "value" | "plan">) {
  return c.kind === "percent" ? `${c.value}% off the first ${PLAN_NAMES[c.plan]} payment` : `${PLAN_NAMES[c.plan]} free for ${c.value} day${c.value === 1 ? "" : "s"}`;
}

/** A10: plan coupons the team makes; owners type them on Plan and billing (server/billing/coupons). */
export function CouponsBoard() {
  const world = useSnapshot().world;
  const ready = useReady();
  const now = useNow(60_000);
  const can = useCan();
  const act = useAct();
  const [kind, setKind] = useState<Coupon["kind"]>("percent");
  const [plan, setPlan] = useState<CouponPlan>("growth");
  const [form, setForm] = useState<Record<Field, string>>({ code: "", value: "20", limit: "", ends: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [pause, setPause] = useState<string | null>(null);
  const refs = { code: useRef<HTMLInputElement>(null), value: useRef<HTMLInputElement>(null), limit: useRef<HTMLInputElement>(null), ends: useRef<HTMLInputElement>(null) };
  const coupons = useMemo(() => Object.values(world.coupons).sort((a, b) => Number(b.active) - Number(a.active) || b.at - a.at), [world.coupons]);
  const today = now ? istDay(now) : "";

  const check = (f: Field, v: string): string | undefined => {
    const t = v.trim();
    if (f === "code") {
      const c = t.toUpperCase();
      if (!c) return "Give the coupon a code";
      if (!couponPattern.test(c)) return "Use 4 to 20 capital letters and digits, like GROW20";
      if (world.coupons[c]) return `${c} already exists, choose another code`;
      return undefined;
    }
    if (f === "value") {
      const n = Number(t);
      if (kind === "percent") return Number.isInteger(n) && n >= 1 && n <= 90 ? undefined : "Give a percentage from 1 to 90, or free days for a free plan";
      return Number.isInteger(n) && n >= 1 && n <= 366 ? undefined : "Give from 1 to 366 free days";
    }
    if (f === "limit") return !t || (Number.isInteger(Number(t)) && Number(t) >= 1) ? undefined : "Write how many businesses can use it, or leave it empty";
    return !t || (today && t >= today) ? undefined : "Choose an end date from today on";
  };

  const create = () => {
    const next = { code: check("code", form.code), value: check("value", form.value), limit: check("limit", form.limit), ends: check("ends", form.ends) };
    setErrors(next);
    const first = (["code", "value", "limit", "ends"] as Field[]).find((f) => next[f]);
    if (first) {
      refs[first].current?.focus();
      return;
    }
    const code = form.code.trim().toUpperCase();
    const ok = act("coupon.add", { code, kind, value: Number(form.value), plan, limit: form.limit.trim() ? Number(form.limit) : null, ends: form.ends.trim() || null });
    if (!ok) return;
    toast(`${code} is live, owners type it on Plan and billing`, { tone: "ok" });
    setForm((f) => ({ ...f, code: "" }));
  };

  const setOn = (code: string, on: boolean) => {
    if (!act("coupon.active", { code, active: on })) return;
    toast(on ? `${code} is on again` : `${code} paused, businesses that already used it keep what it gave`, { tone: on ? "ok" : "info" });
  };

  const field = (f: Field, label: string, props: { placeholder?: string; type?: string; inputMode?: "numeric" } = {}) => (
    <label className="lbl" style={{ marginTop: "12px" }}>
      {label}
      <Inp
        ref={refs[f] as React.Ref<HTMLInputElement>}
        value={form[f]}
        placeholder={props.placeholder}
        inputMode={props.inputMode}
        invalid={!!errors[f]}
        onChange={(e) => {
          setForm({ ...form, [f]: f === "code" ? e.target.value.toUpperCase() : e.target.value });
          if (errors[f]) setErrors({ ...errors, [f]: undefined });
        }}
        onBlur={() => form[f] && setErrors((x) => ({ ...x, [f]: check(f, form[f]) }))}
        type={props.type ?? "text"}
        autoCapitalize={f === "code" ? "characters" : undefined}
        style={{ height: "48px", gap: "8px" }}
      />
      {errors[f] && <p className="field-error" role="alert">{errors[f]}</p>}
    </label>
  );

  const pausing = pause ? world.coupons[pause] : null;
  const ends = (c: Coupon) => (!c.ends ? "No end date" : today && c.ends < today ? `Ended ${dayLabel(c.ends)}` : dayLabel(c.ends));
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Plan coupons</h1>
        {can("coupon.add") && (
          <button
            className="btn ink sm"
            type="button"
            data-submit
            title="Fill in the form below, then press Enter or this button"
            onClick={() => {
              if (!form.code.trim()) {
                refs.code.current?.focus();
                refs.code.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                return;
              }
              create();
            }}
          >
            <Icon name="plus" size={18} />New coupon
          </button>
        )}
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>Codes for VyapaarMate plans only, each business can use a code once. Shops make their own customer offers in their app.</p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "860px" }}>
          <thead><tr><th>Code</th><th>What it gives</th><th>Used</th><th>Ends</th><th>On</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {coupons.map((c, i) => (
                <Row key={c.id} sig={`${c.active}|${c.used}`} index={i}>
                  <td><b className="num" style={{ fontSize: "17px" }}>{c.id}</b><br /><span className="muted" style={{ fontSize: 13 }}>Made by {c.by}</span></td>
                  <td>{couponGives(c)}</td>
                  <td>{c.limit ? <><Num value={ready ? c.used : null} className="" /> of {c.limit}</> : <Num value={ready ? c.used : null} className="" />}</td>
                  <td>{ends(c)}</td>
                  <td>{can("coupon.active") ? <Switch on={c.active} label={c.id} onChange={(on) => (on ? setOn(c.id, true) : setPause(c.id))} /> : c.active ? "On" : "Paused"}</td>
                </Row>
              ))}
            </Rows>
            {ready && !coupons.length && <tr><td colSpan={5} className="muted">No coupons yet{can("coupon.add") ? ", make the first one below" : ""}</td></tr>}
          </tbody>
        </table>
      </div>
      {can("coupon.add") && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
          style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}
        >
          <section style={{ flex: "1 1 360px", minWidth: "0" }}>
            <p className="d" style={{ fontSize: "20px" }}>New coupon</p>
            {field("code", "Code", { placeholder: "Letters and digits, like GROW20" })}
            <div className="lbl" style={{ marginTop: "12px" }}>
              Gives
              <Seg items={["Percent off the first payment", "Free days"]} index={kind === "percent" ? 0 : 1} onChange={(i) => { setKind(i === 0 ? "percent" : "days"); setForm((f) => ({ ...f, value: i === 0 ? "20" : "30" })); setErrors((x) => ({ ...x, value: undefined })); }} label="Gives" {...SEG_STYLE} />
            </div>
            <div className="lbl" style={{ marginTop: "12px" }}>
              On
              <Seg items={["Growth", "Pro"]} index={plan === "growth" ? 0 : 1} onChange={(i) => setPlan(i === 0 ? "growth" : "pro")} label="Plan" {...SEG_STYLE} />
            </div>
            {field("value", kind === "percent" ? "Percent off" : "Free days", { inputMode: "numeric" })}
            {field("limit", "How many businesses can use it", { placeholder: "Empty for no limit", inputMode: "numeric" })}
            {field("ends", "Last day it works", { type: "date" })}
            <button type="submit" className="btn ink" style={{ marginTop: "16px" }}>Make {form.code.trim() ? form.code.trim().toUpperCase() : "the coupon"}</button>
          </section>
          <section style={{ flex: "1 1 360px", minWidth: "0" }}>
            <div className="panel" style={{ padding: "14px 16px", marginTop: "36px", fontSize: "14px", lineHeight: "1.5" }}>
              {couponGives({ kind, plan, value: Number(form.value) || 0 })}. A percentage comes off the plan&apos;s price for the first paid period, never extras or renewals. Free days start at once for a business on Free, then it moves back to Free unless it pays. Coupons never change the commission: it is 0% on every plan.
            </div>
          </section>
        </form>
      )}
      <Confirm
        open={!!pausing}
        onClose={() => setPause(null)}
        title={`Pause ${pausing?.id ?? ""}?`}
        body="Businesses can't use this code until you switch it back on. Those that already used it keep what it gave."
        confirm="Pause coupon"
        onConfirm={() => pausing && setOn(pausing.id, false)}
      />
    </>
  );
}

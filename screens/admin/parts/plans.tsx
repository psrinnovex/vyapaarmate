"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon, Inp, Switch, toast } from "@/ui/vm";
import { inr } from "@/features/sync/format";
import { FOUNDING_LIMIT, type Coupon } from "./data";
import { Confirm, downloadCsv, Num, Row, Rows, useRowNav } from "./kit";
import { planCounts, useDirectory, useReady } from "./live";
import { audit, update, useAdmin } from "./store";

const ORDER = { growth: 0, pro: 1, founding: 2, free: 3 } as const;

export function PlansBoard() {
  const router = useRouter();
  const dir = useDirectory();
  const ready = useReady();
  const rows = dir.filter((r) => r.shop.status !== "REJECTED").sort((a, b) => ORDER[a.billing.plan] - ORDER[b.billing.plan] || a.shop.name.localeCompare(b.shop.name));
  const counts = planCounts(dir);
  const mrr = dir.reduce((s, r) => s + (r.shop.status === "APPROVED" ? r.billing.monthly : 0), 0);
  const [active, setActive] = useRowNav(rows.length, (i) => rows[i] && router.push(`/admin/shops/${rows[i].shop.slug}`, { transitionTypes: ["nav-forward"] }));

  const exportInvoices = () => {
    const paid = rows.filter((r) => r.billing.plan === "growth" || r.billing.plan === "pro");
    downloadCsv("pshr-invoices-26-27.csv", [
      ["Invoice", "Shop", "Shop GSTIN", "Plan", "Amount", "State"],
      ...paid.map((r, i) => [`PSHR/26-27/${String(41 + i).padStart(4, "0")}`, r.shop.legalName, r.shop.gstin || "Not given", r.billing.label, r.billing.amount, r.billing.state.text])
    ]);
    audit("Exported invoices", `${paid.length} invoices for the accountant`, "export");
    toast(`${paid.length} invoices exported for the accountant.`, { tone: "ok" });
  };

  const kpi = (label: string, value: number | null, sub?: React.ReactNode, format?: (n: number) => string) => (
    <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
      <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
      <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={value} format={format} /></p>
      {sub && <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>{sub}</p>}
    </div>
  );

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Plans and invoices</h1>
        <button className="btn out sm" type="button" onClick={exportInvoices}><Icon name="download" size={18} />Invoices for the accountant</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {kpi("Free", ready ? counts.free : null)}
        {kpi("Founding 100 (Pro free)", ready ? counts.founding : null, <>{ready ? FOUNDING_LIMIT - counts.founding : "—"} places left</>)}
        {kpi("Growth", ready ? counts.growth : null)}
        {kpi("Pro", ready ? counts.pro : null)}
        {kpi("Monthly recurring", ready ? mrr : null, "before GST", (n) => inr(Math.round(n / 100) * 100))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>Shop</th><th>Plan</th><th>Next charge</th><th>Amount</th><th>State</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {rows.map((r, i) => (
                <Row key={r.shop.id} sig={`${r.billing.state.text}|${r.billing.next}`} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td><b>{r.shop.name}</b></td>
                  <td>{r.billing.label}</td>
                  <td>{r.billing.next}</td>
                  <td>{r.billing.amount}</td>
                  <td><span className={`chip ${r.billing.state.tone}`}>{r.billing.state.text}</span></td>
                </Row>
              ))}
            </Rows>
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------- Coupons (A10) ----------
type Field = "code" | "gives" | "limit";

export function CouponsBoard() {
  const admin = useAdmin();
  const dir = useDirectory();
  const ready = useReady();
  const [form, setForm] = useState({ code: "", gives: "Growth free for 1 month", limit: "50 shops" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [pause, setPause] = useState<string | null>(null);
  const refs = { code: useRef<HTMLInputElement>(null), gives: useRef<HTMLInputElement>(null), limit: useRef<HTMLInputElement>(null) };
  const founding = planCounts(dir).founding;
  const coupons = admin.coupons;

  const check = (f: Field, v: string): string | undefined => {
    if (f === "code") {
      const c = v.trim().toUpperCase();
      if (!c) return "Give the coupon a code.";
      if (!/^[A-Z0-9]{4,16}$/.test(c)) return "Use 4 to 16 letters or numbers, like PILOTVJA.";
      if (coupons.some((x) => x.code === c)) return `${c} already exists. Choose another code.`;
      return undefined;
    }
    if (f === "gives") return v.trim().length < 4 ? "Say what the coupon gives, like Growth free for 1 month." : undefined;
    if (!v.trim() || /no limit/i.test(v)) return undefined;
    return /\d/.test(v) && Number(v.replace(/\D/g, "")) > 0 ? undefined : "Write how many shops can use it, like 50 shops.";
  };

  const create = () => {
    const next = { code: check("code", form.code), gives: check("gives", form.gives), limit: check("limit", form.limit) };
    setErrors(next);
    const first = (["code", "gives", "limit"] as Field[]).find((f) => next[f]);
    if (first) {
      refs[first].current?.focus();
      return;
    }
    const code = form.code.trim().toUpperCase();
    const limit = form.limit.trim() && !/no limit/i.test(form.limit) ? Number(form.limit.replace(/\D/g, "")) : null;
    const coupon: Coupon = { code, gives: form.gives.trim(), used: 0, limit, ends: "No end date", on: true };
    update((s) => ({ ...s, coupons: [coupon, ...s.coupons] }));
    audit("Created coupon", code, "coupon");
    toast(`${code} is live. Shops can use it on the plan page.`, { tone: "ok" });
    setForm((f) => ({ ...f, code: "" }));
  };

  const setOn = (code: string, on: boolean) => {
    update((s) => ({ ...s, coupons: s.coupons.map((c) => (c.code === code ? { ...c, on } : c)) }));
    audit(on ? "Switched on coupon" : "Paused coupon", code, "coupon");
    toast(on ? `${code} is on again.` : `${code} paused. Shops that already used it keep their offer.`, { tone: on ? "ok" : "info" });
  };

  const field = (f: Field, label: string, top: number, placeholder?: string) => (
    <label className="lbl" style={{ marginTop: `${top}px` }}>
      {label}
      <Inp
        ref={refs[f] as React.Ref<HTMLInputElement>}
        value={form[f]}
        placeholder={placeholder}
        invalid={!!errors[f]}
        onChange={(e) => {
          setForm({ ...form, [f]: f === "code" ? e.target.value.toUpperCase() : e.target.value });
          if (errors[f]) setErrors({ ...errors, [f]: undefined });
        }}
        onBlur={() => form[f] && setErrors((x) => ({ ...x, [f]: check(f, form[f]) }))}
        type="text"
        autoCapitalize={f === "code" ? "characters" : undefined}
        style={{ height: "48px", gap: "8px" }}
      />
      {errors[f] && <p className="field-error" role="alert">{errors[f]}</p>}
    </label>
  );

  const pausing = coupons.find((c) => c.code === pause);
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Plan coupons</h1>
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
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>Codes for VyapaarMate plans only. Shops make their own customer offers in their app.</p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "860px" }}>
          <thead><tr><th>Code</th><th>What it gives</th><th>Used</th><th>Ends</th><th>On</th></tr></thead>
          <tbody>
            <Rows ready={ready}>
              {coupons.map((c, i) => {
                const used = c.code === "FOUNDING100" ? founding : (c.used ?? 0);
                return (
                  <Row key={c.code} sig={`${c.on}|${used}`} index={i}>
                    <td><b className="num" style={{ fontSize: "17px" }}>{c.code}</b></td>
                    <td>{c.gives}</td>
                    <td>{c.limit ? <><Num value={ready ? used : null} className="" /> of {c.limit}</> : used}</td>
                    <td>{c.ends}</td>
                    <td><Switch on={c.on} label={c.code} onChange={(on) => (on ? setOn(c.code, true) : setPause(c.code))} /></td>
                  </Row>
                );
              })}
            </Rows>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          {field("code", "New code", 0, "Letters and numbers")}
          {field("gives", "Gives", 14)}
          {field("limit", "Limit", 14)}
        </section>
        <section style={{ flex: "1 1 360px", minWidth: "0" }}>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "24px", fontSize: "14px", lineHeight: "1.5" }}>Coupons never change the commission: it is 0% on every plan.</div>
        </section>
      </div>
      <Confirm
        open={!!pausing}
        onClose={() => setPause(null)}
        title={`Pause ${pausing?.code ?? ""}?`}
        body="New shops can't use this code until you switch it back on. Shops already on it keep their offer."
        confirm="Pause coupon"
        onConfirm={() => pausing && setOn(pausing.code, false)}
      />
    </>
  );
}

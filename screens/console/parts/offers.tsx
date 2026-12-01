"use client";

import "@/screens/join/parts/forms.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { SyncProvider, useClient, useWorld } from "@/features/sync/react";
import { ownerKey } from "@/features/sync/runtime";
import { DEMO_OWNER_SHOP } from "@/features/sync/seed";
import type { Offer } from "@/features/sync/model";
import { Icon, PhoneScreen, Switch, toast } from "@/ui/vm";
import { CHECKS, inr } from "@/screens/join/parts/checks";
import { Field, FormProvider, LeaveGuard, SegField, useLocalForm } from "@/screens/join/parts/form";
import { createStore } from "@/screens/join/parts/store";

/** Rupee-off offers and schedules live here (the demo world only knows percent offers). */
interface LocalOffer {
  code: string;
  title: string;
  rupees: number;
  minOrder: number;
  active: boolean;
  uses: number;
}
interface OfferMeta {
  starts: string;
  ends: string;
  perCustomer: number;
}
export const offerStore = createStore<{ rupeeOffers: LocalOffer[]; meta: Record<string, OfferMeta> }>("vm.offers.v1", { rupeeOffers: [], meta: {} });

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const dateLabel = (iso: string) => (iso ? dayFmt.format(new Date(`${iso}T12:00:00`)).replace(",", "") : "");

function OffersList() {
  const world = useWorld();
  const client = useClient();
  const local = offerStore.use();
  const offers = Object.values(world.offers).filter((o) => o.shopId === DEMO_OWNER_SHOP);
  const toggle = (o: Offer, on: boolean) => {
    const res = client.mutate("offer.active", { offerId: o.id, active: on });
    if (res.ok) toast(`${o.code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onClick: () => client.mutate("offer.active", { offerId: o.id, active: !on }) } });
  };
  const toggleLocal = (code: string, on: boolean) => {
    const set = (v: boolean) => offerStore.set((cur) => ({ rupeeOffers: cur.rupeeOffers.map((x) => (x.code === code ? { ...x, active: v } : x)) }));
    set(on);
    toast(`${code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onClick: () => set(!on) } });
  };
  const sub = (code: string, uses: number, extra: string) => {
    const m = local.meta[code];
    return `Used ${uses} ${uses === 1 ? "time" : "times"}${extra}${m?.ends ? `, ends ${dateLabel(m.ends)}` : ""}`;
  };
  if (!offers.length && !local.rupeeOffers.length) return <p className="muted" style={{ marginTop: "16px" }}>Loading your offers…</p>;
  const card = (key: string, code: string, title: string, used: string, on: boolean, flip: (v: boolean) => void) => (
    <div key={key} className="card arrive" style={{ padding: "12px 14px", marginTop: "10px", display: "flex", gap: "12px", alignItems: "center" }}>
      <span style={{ flex: "1" }}>
        <b className="num" style={{ fontSize: "18px" }}>
          {code}
        </b>
        <br />
        <span style={{ fontSize: "14px" }}>{title}</span>
        <br />
        <span className="muted" style={{ fontSize: "13px" }}>
          {used}
        </span>
      </span>
      <Switch on={on} onChange={flip} label={code} />
    </div>
  );
  return (
    <>
      {[...local.rupeeOffers].reverse().map((o) => card(`l-${o.code}`, o.code, o.title, sub(o.code, o.uses, ""), o.active, (v) => toggleLocal(o.code, v)))}
      {offers
        .slice()
        .reverse()
        .map((o) => card(o.id, o.code, o.title, sub(o.code, o.uses, o.uses ? `, about ${inr(Math.round((o.uses * o.minOrder * o.percent) / 100 / 100) * 100)} given` : ""), o.active, (v) => toggle(o, v)))}
    </>
  );
}

/** B32: the shop's offers, switched on and off live (checkout sees the change at once). */
export function OffersScreen() {
  return (
    <SyncProvider device={ownerKey()}>
      <PhoneScreen
        area="console"
        pad="48px 18px 0"
        bottom={
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <Link className="btn ink lg" style={{ width: "100%" }} href="/console/offers/new" transitionTypes={["nav-forward"]} title="New offer">
              <Icon name="plus" size={18} />
              New offer
            </Link>
          </div>
        }
      >
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/more" transitionTypes={["nav-back"]}>
            <Icon name="back" size={22} />
          </Link>
          <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
            Offers
          </h1>
        </div>
        <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
          Codes customers type at checkout. You pay the discount; we take nothing.
        </p>
        <OffersList />
      </PhoneScreen>
    </SyncProvider>
  );
}

const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

function OfferEditorInner() {
  const world = useWorld();
  const client = useClient();
  const router = useRouter();
  const [start] = useState(() => {
    const d = new Date(Date.now() + 330 * 60_000);
    d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
    return d.toISOString().slice(0, 10);
  });
  const initial = useMemo(() => ({ code: "SAT15", kind: 0, discount: "15", min: "200", starts: start, ends: start, per: "1" }), [start]);
  const { form, vals } = useLocalForm(initial);
  const [today] = useState(todayIso);
  const dirty = Object.keys(initial).some((k) => String((vals as Record<string, unknown>)[k]) !== String((initial as Record<string, unknown>)[k]));
  const rupee = Number(vals.kind) === 1;
  const disc = Number(String(vals.discount).replace(/[^\d.]/g, "")) || 0;
  const min = Number(String(vals.min).replace(/[^\d.]/g, "")) || 0;
  const sample = Math.max(min + 40, 240);
  const pays = rupee ? sample - disc : Math.round(sample * (1 - disc / 100));
  const when = vals.starts === vals.ends ? `on ${dateLabel(String(vals.starts))}` : `from ${dateLabel(String(vals.starts))} to ${dateLabel(String(vals.ends))}`;
  const taken = (code: string) => Object.values(world.offers).some((o) => o.shopId === DEMO_OWNER_SHOP && o.code === code) || offerStore.get().rupeeOffers.some((o) => o.code === code);

  const save = () => {
    if (!form.validateAll()) return false;
    const code = String(vals.code).trim().toUpperCase();
    const title = rupee ? `₹${disc} off orders over ₹${min}` : `${disc}% off orders over ₹${min}`;
    if (rupee) offerStore.set((cur) => ({ rupeeOffers: [...cur.rupeeOffers, { code, title, rupees: disc, minOrder: min * 100, active: true, uses: 0 }] }));
    else if (!client.mutate("offer.add", { shopId: DEMO_OWNER_SHOP, code, title, percent: disc, minOrder: Math.round(min * 100) }).ok) return false;
    offerStore.set((cur) => ({ meta: { ...cur.meta, [code]: { starts: String(vals.starts), ends: String(vals.ends), perCustomer: Number(vals.per) } } }));
    toast(`${code} is on. Customers can use it at checkout.`, { tone: "ok" });
    router.push("/console/offers", { transitionTypes: ["nav-back"] });
    return true;
  };

  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="console"
        pad="48px 20px 0"
        bottom={
          <div data-console-dock style={{ display: "grid", gap: "8px" }}>
            <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={save}>
              Turn on offer
            </button>
          </div>
        }
      >
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/offers" transitionTypes={["nav-back"]}>
            <Icon name="back" size={22} />
          </Link>
          <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
            New offer
          </h1>
        </div>
        <Field
          name="code"
          label="Code customers type"
          check="offerCode"
          also={(v) => (taken(v.trim().toUpperCase()) ? `${v.trim().toUpperCase()} already exists. Choose another code.` : null)}
          transform="upper"
          maxLength={12}
          autoComplete="off"
          labelStyle={{ marginTop: "8px" }}
          style={{ height: "48px", gap: "8px" }}
          hint="Letters and numbers, no spaces"
        />
        <SegField name="kind" label="Kind of discount" items={[<Fragment key={0}>% off</Fragment>, <Fragment key={1}>₹ off</Fragment>]} />
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px", alignItems: "start" }}>
          <Field
            name="discount"
            label="Discount"
            check={rupee ? (v) => CHECKS.rupees(v) ?? (Number(v) < 1 ? "Enter at least ₹1." : Number(v) >= min && min > 0 ? "The discount must be less than the minimum order." : null) : "percent"}
            inputMode="decimal"
            transform="digits"
            labelStyle={{ marginTop: "12px" }}
            style={{ height: "48px", gap: "8px" }}
            pre={rupee ? <>₹</> : undefined}
            post={rupee ? undefined : <>%</>}
          />
          <Field name="min" label="Minimum order" check="rupees" inputMode="numeric" transform="digits" labelStyle={{ marginTop: "12px" }} style={{ height: "48px", gap: "8px" }} pre={<>₹</>} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px", alignItems: "start" }}>
          <Field name="starts" label="Starts" type="date" min={today} check={(v) => (!v ? "Choose a start day." : v < today ? "Start today or later." : null)} labelStyle={{ marginTop: "10px" }} style={{ height: "48px", gap: "8px" }} />
          <Field name="ends" label="Ends" type="date" check={(v) => (!v ? "Choose an end day." : v < String(form.values.get("starts")) ? "The end can't be before the start." : null)} labelStyle={{ marginTop: "10px" }} style={{ height: "48px", gap: "8px" }} />
        </div>
        <Field name="per" label="Uses per customer" check="wholeNumber" inputMode="numeric" transform="digits" maxLength={2} labelStyle={{ marginTop: "14px" }} style={{ height: "48px", gap: "8px" }} />
        <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5" }} aria-live="polite">
          Preview:{" "}
          <b>
            {rupee ? `₹${disc}` : `${disc}%`} off orders over ₹{min} {when}.
          </b>{" "}
          On a ₹{sample} order the customer pays ₹{Math.max(0, pays)}.
        </div>
        <LeaveGuard dirty={dirty} onSave={save} count={Object.keys(initial).filter((k) => String((vals as Record<string, unknown>)[k]) !== String((initial as Record<string, unknown>)[k])).length} />
      </PhoneScreen>
    </FormProvider>
  );
}

/** B33: the offer editor, with a live preview of what the customer pays. */
export function OfferEditor() {
  return (
    <SyncProvider device={ownerKey()}>
      <OfferEditorInner />
    </SyncProvider>
  );
}

"use client";

import "@/screens/join/parts/forms.css";
import Link, { useRouter } from "@/ui/link";
import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useMemo, useState } from "react";
import { SyncProvider, useClient, useNow, useSnapshot, useWorld } from "@/features/sync/react";
import { ownerKey } from "@/features/sync/runtime";
import { offerStart } from "@/features/festival-prep";
import { platformFacts } from "@/features/platform";
import { BUSINESS } from "@/features/sync/business";
import { istDay, type Offer } from "@/features/sync/model";
import { offerDay, offerGiven, offerState, offerWords } from "@/features/sync/offers";
import { Icon, PhoneScreen, Switch, toast } from "@/ui/vm";
import { CHECKS, inr } from "@/screens/join/parts/checks";
import { Field, FormProvider, LeaveGuard, SegField, useLocalForm } from "@/screens/join/parts/form";
import { createStore } from "@/screens/join/parts/store";

/**
 * Offers this device saved before rupee offers, days and limits were kept on the shop (they never
 * reached customers). They are listed so the owner can make them live; nothing is sent by itself.
 */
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

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const dateLabel = (iso: string) => (iso ? dayFmt.format(new Date(`${iso}T12:00:00+05:30`)).replace(",", "") : "");
const todayIso = () => istDay(Date.now());

function OffersList() {
  const { world, ready } = useSnapshot();
  const client = useClient();
  const local = offerStore.use();
  const now = useNow(60_000);
  const today = istDay(now);
  const offers = Object.values(world.offers)
    .filter((o) => o.shopId === BUSINESS)
    .sort((a, b) => Number(offerState(b, today) === "on") - Number(offerState(a, today) === "on") || b.uses - a.uses);
  const leftovers = local.rupeeOffers.filter((l) => !offers.some((o) => o.code === l.code));
  const toggle = (o: Offer, on: boolean) => {
    const res = client.mutate("offer.active", { offerId: o.id, active: on });
    if (res.ok) toast(`${o.code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onClick: () => client.mutate("offer.active", { offerId: o.id, active: !on }) } });
  };
  const makeLive = (l: LocalOffer) => {
    const m = local.meta[l.code];
    const days = m && m.ends >= today ? { starts: m.starts < today ? today : m.starts, ends: m.ends } : {};
    const res = client.mutate("offer.add", { shopId: BUSINESS, code: l.code, title: "", percent: 0, rupees: Math.round(l.rupees * 100), minOrder: l.minOrder, ...days, perCustomer: m?.perCustomer ?? 0 });
    if (!res.ok) return;
    offerStore.set((cur) => ({ rupeeOffers: cur.rupeeOffers.filter((x) => x.code !== l.code) }));
    toast(`${l.code} is live. Customers can use it at checkout.`, { tone: "ok" });
  };
  if (!ready) return <p className="muted" style={{ marginTop: "16px" }}>Loading your offers…</p>;
  if (!offers.length && !leftovers.length)
    return (
      <p className="muted" style={{ marginTop: "16px" }}>
        No offers yet. Make one and customers see it on your page and at checkout.
      </p>
    );
  return (
    <>
      {leftovers.map((l) => (
        <div key={`l-${l.code}`} className="card" style={{ padding: "12px 16px", marginTop: "10px", display: "flex", gap: "12px", alignItems: "center" }}>
          <span style={{ flex: "1" }}>
            <b className="num" style={{ fontSize: "18px" }}>
              {l.code}
            </b>
            <br />
            <span style={{ fontSize: "14px" }}>{l.title}</span>
            <br />
            <span className="muted" style={{ fontSize: "13px" }}>
              Saved on this computer only; customers can&apos;t use it yet
            </span>
          </span>
          <button type="button" className="btn out sm" onClick={() => makeLive(l)}>
            Make live
          </button>
        </div>
      ))}
      {offers.map((o) => {
        const state = offerState(o, today);
        const given = offerGiven(world.orders, o, now);
        return (
          <div key={o.id} className="card arrive" style={{ padding: "12px 16px", marginTop: "10px", display: "flex", gap: "12px", alignItems: "center" }}>
            <span style={{ flex: "1" }}>
              <b className="num" style={{ fontSize: "18px" }}>
                {o.code}
              </b>{" "}
              {state === "later" && <span className="chip wait">Starts {offerDay(o.starts as string)}</span>}
              {state === "ended" && <span className="chip">Ended {offerDay(o.ends as string)}</span>}
              <br />
              <span style={{ fontSize: "14px" }}>{offerWords(o, today)}</span>
              <br />
              <span className="muted" style={{ fontSize: "13px" }}>
                Used {o.uses} {o.uses === 1 ? "time" : "times"}
                {given ? `, ${inr(given)} off in the last 14 days` : ""}
              </span>
            </span>
            <Switch on={o.active} onChange={(v) => toggle(o, v)} label={o.code} />
          </div>
        );
      })}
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

function OfferEditorInner() {
  const world = useWorld();
  const client = useClient();
  const router = useRouter();
  const [start] = useState(() => {
    const d = new Date(Date.now() + 330 * 60_000);
    d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
    return d.toISOString().slice(0, 10);
  });
  // From a festival on the counter (parts/festival.tsx): its code, on until the day.
  const festivalId = useSearchParams().get("festival");
  const [opened] = useState(() => Date.now());
  const initial = useMemo(() => {
    const festival = platformFacts().festivals.find((f) => f.id === festivalId);
    return { code: "SAT15", kind: 0, discount: "15", min: "200", starts: start, ends: start, per: "1", ...(festival ? offerStart(festival, opened) : {}) };
  }, [start, festivalId, opened]);
  const { form, vals } = useLocalForm(initial);
  const [today] = useState(todayIso);
  const dirty = Object.keys(initial).some((k) => String((vals as Record<string, unknown>)[k]) !== String((initial as Record<string, unknown>)[k]));
  const rupee = Number(vals.kind) === 1;
  const disc = Number(String(vals.discount).replace(/[^\d.]/g, "")) || 0;
  const min = Number(String(vals.min).replace(/[^\d.]/g, "")) || 0;
  const sample = Math.max(min + 40, 240);
  const pays = rupee ? sample - disc : Math.round(sample * (1 - disc / 100));
  const taken = (code: string) => Object.values(world.offers).some((o) => o.shopId === BUSINESS && o.code === code) || offerStore.get().rupeeOffers.some((o) => o.code === code);

  const save = () => {
    if (!form.validateAll()) return false;
    const code = String(vals.code).trim().toUpperCase();
    const starts = String(vals.starts);
    // Everything goes on the shop's offer, so the shop page, cart, checkout and the server all keep the same days and limit.
    const res = client.mutate("offer.add", {
      shopId: BUSINESS,
      code,
      title: "",
      percent: rupee ? 0 : Math.round(disc),
      ...(rupee ? { rupees: Math.round(disc * 100) } : {}),
      minOrder: Math.round(min * 100),
      starts,
      ends: String(vals.ends),
      perCustomer: Number(vals.per) || 0
    });
    if (!res.ok) return false;
    toast(starts > today ? `${code} starts on ${dateLabel(starts)}. Customers can use it at checkout from then.` : `${code} is on. Customers can use it at checkout.`, { tone: "ok" });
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
        <Field
          name="per"
          label="Uses per customer"
          check={(v) => (!/^\d{1,2}$/.test(v) || Number(v) > 20 ? "Enter 1 to 20, or 0 for no limit." : null)}
          inputMode="numeric"
          transform="digits"
          maxLength={2}
          hint="0 for no limit"
          labelStyle={{ marginTop: "14px" }}
          style={{ height: "48px", gap: "8px" }}
        />
        <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5" }} aria-live="polite">
          Preview:{" "}
          <b>
            {offerWords(
              { percent: rupee ? 0 : disc, rupees: rupee ? Math.round(disc * 100) : undefined, minOrder: Math.round(min * 100), starts: String(vals.starts), ends: String(vals.ends), perCustomer: Number(vals.per) || 0 },
              today
            )}
            .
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
      <Suspense fallback={null}>
        <OfferEditorInner />
      </Suspense>
    </SyncProvider>
  );
}

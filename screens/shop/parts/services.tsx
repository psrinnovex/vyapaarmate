"use client";

import Link from "@/ui/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useNow } from "@/features/sync/react";
import { inr, plural } from "@/features/sync/format";
import type { Shop, World } from "@/features/sync/model";
import { dayHours } from "@/features/hours";
import { Icon, Photo, Seg, ShopLogo, toast } from "@/ui/vm";
import { atIST, categoriesOf, clock, istDayOf, itemByKey, itemsOf, openLine, orderByKey, parseHours, queueOf, shortDate } from "./data";
import { useShop } from "./hooks";
import { Choices, Skeleton } from "./kit";
import { getShopState, setCart, startCart, useShopState } from "./store";

const back = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" } as const;

function serviceLines(shop: Shop | null) {
  const { cart } = getShopState();
  return shop && cart.shopId === shop.id ? cart.lines : [];
}

function toggleService(shop: Shop, itemId: string, multiple: boolean) {
  const { cart } = getShopState();
  const mine = cart.shopId === shop.id;
  if (!mine && cart.lines.length) toast(`Started a new booking at ${shop.name}`, { tone: "info" });
  const lines = mine ? cart.lines : [];
  const has = lines.some((l) => l.itemId === itemId);
  const next = multiple ? (has ? lines.filter((l) => l.itemId !== itemId) : [...lines, { itemId, qty: 1 }]) : [{ itemId, qty: 1 }];
  if (mine) setCart({ lines: next, type: "SERVICE_AT_LOCATION", slot: null });
  else startCart(shop.id, next, { type: "SERVICE_AT_LOCATION" });
}

/** C03: choose services (salon, one or more) or a consultation (clinic, one). */
export function Services({ slug, preselect }: { slug: string; preselect?: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const now = useNow(60_000);
  const cats = useMemo(() => (shop ? categoriesOf(world, shop.id) : []), [world, shop]);
  const [tab, setTab] = useState(0);

  useEffect(() => {
    if (!ready || !loaded || !shop || !preselect) return;
    const item = itemByKey(world, shop.id, preselect);
    if (item && !serviceLines(shop).length) toggleService(shop, item.id, true);
    // Only when the page opens with a service in its address.
  }, [ready, loaded, shop?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shop) return <Skeleton h={300} />;
  const clinic = shop.kind === "clinic";
  const chosen = cart.shopId === shop.id ? cart.lines.map((l) => l.itemId) : [];
  const open = openLine(shop, now);
  const items = clinic ? itemsOf(world, shop.id) : itemsOf(world, shop.id, cats[tab]?.id);
  const options = items.map((i) => ({
    value: i.id,
    title: i.name,
    sub: clinic ? `About ${i.minutes ?? 15} min, fee ${inr(i.price)}` : `${i.minutes ?? 30} min, ${inr(i.price)}${!i.available ? ", not available today" : ""}`,
    disabled: !i.available,
    media: i.photo ? <Photo value={i.photo} alt="" ratio="1 / 1" sizes="56px" style={{ width: 56, height: 56, borderRadius: 10, flexShrink: 0 }} /> : undefined
  }));

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back to shops" style={back} href="/shops" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        {shop.logo && <ShopLogo shop={shop} size={40} style={{ marginRight: 6 }} />}
        <p className="d" style={{ fontSize: 24, flex: 1, minWidth: 0 }}>
          {shop.name}
        </p>
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        {clinic ? `${shop.area}, ${shop.city}. Consultations only.` : `${shop.area}, ${open.open ? open.text.toLowerCase() : "closed now"}. Pick one or more.`}
      </p>
      {!clinic && cats.length > 1 && (
        <Seg
          label="Service type"
          index={tab}
          onChange={setTab}
          style={{ display: "flex", padding: 4, background: "#f2f4f0", borderRadius: 10, marginTop: 14, fontSize: 15 }}
          onStyle={{ flex: 1, textAlign: "center", padding: "8px 12px", borderRadius: 7, fontWeight: 600, background: "#fff" }}
          offStyle={{ flex: 1, textAlign: "center", padding: "8px 12px", borderRadius: 7, fontWeight: 600, color: "#5b6259", background: "transparent" }}
          items={cats.map((c) => (
            <Fragment key={c.id}>{c.name}</Fragment>
          ))}
        />
      )}
      <Choices label={clinic ? "Consultation" : "Services"} multiple={!clinic} options={options} value={chosen} onChange={(id) => toggleService(shop, id, !clinic)} style={{ marginTop: clinic ? 16 : 12 }} />
      {clinic && (
        <>
          <div className="panel" style={{ padding: "14px 16px", marginTop: 18, fontSize: 14, lineHeight: 1.5 }}>
            <p style={{ display: "flex", gap: 10 }}>
              <Icon name="shield" size={18} />
              <span>We don&apos;t ask about symptoms or health details here. Tell the doctor in person.</span>
            </p>
          </div>
          <div className="card" style={{ padding: "14px 16px", marginTop: 10, fontSize: 14, lineHeight: 1.5 }}>
            Fees are set by the clinic. Pay at the clinic, or by UPI straight to the clinic. No booking charge.
          </div>
        </>
      )}
    </>
  );
}

export function ServicesDock({ slug }: { slug: string }) {
  const { world, shop } = useShop(slug);
  const { cart } = useShopState();
  if (!shop) return null;
  const clinic = shop.kind === "clinic";
  const lines = cart.shopId === shop.id ? cart.lines.map((l) => world.items[l.itemId]).filter(Boolean) : [];
  const total = lines.reduce((s, i) => s + i.price, 0);
  const minutes = lines.reduce((s, i) => s + (i.minutes ?? 15), 0);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {!clinic && (
        <p style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }} aria-live="polite">
          <span>{lines.length ? `${plural(lines.length, "service")}, ${minutes} min` : "Pick a service"}</span>
          <b className="num" style={{ fontSize: 20 }}>
            {inr(total)}
          </b>
        </p>
      )}
      {lines.length ? (
        <Link className="btn signal lg" style={{ width: "100%" }} href={`/s/${slug}/book`} transitionTypes={["nav-forward"]}>
          {clinic ? "Choose doctor and time" : "Choose a time"}
        </Link>
      ) : (
        <button type="button" className="btn signal lg" style={{ width: "100%" }} disabled>
          {clinic ? "Choose doctor and time" : "Choose a time"}
        </button>
      )}
    </div>
  );
}

function initials(name: string) {
  return name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface Slot {
  at: number;
  label: string;
  minutes: number;
  taken: boolean;
}

function slotsFor(world: World, shop: Shop, day: string, duration: number, now: number, skip: string | null): Slot[] {
  const step = shop.kind === "clinic" ? 15 : 30;
  const busy = Object.values(world.orders)
    .filter((o) => o.shopId === shop.id && o.slot && o.id !== skip && o.status !== "CANCELLED" && o.status !== "DELIVERED")
    .map((o) => ({ from: o.slot as number, to: (o.slot as number) + Math.max(15, o.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 15) * l.qty, 0)) * 60_000 }));
  const out: Slot[] = [];
  // that day's hours: Sunday's own, or none on a holiday
  for (const r of parseHours(dayHours(shop, atIST(day, 12 * 60)))) {
    for (let m = r.from; m + duration <= r.to; m += step) {
      const at = atIST(day, m);
      const end = at + duration * 60_000;
      const taken = at < now + 15 * 60_000 || busy.some((b) => at < b.to && end > b.from);
      out.push({ at, label: clock(m, false), minutes: m, taken });
    }
  }
  return out;
}

/** C04: pick a day and a time (and, at a clinic, join today's queue instead). */
export function PickTime({ slug, reschedule }: { slug: string; reschedule?: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const now = useNow(30_000);
  const [dayIndex, setDayIndex] = useState(0);

  useEffect(() => {
    if (!ready || !loaded || !shop) return;
    const old = reschedule ? orderByKey(world, reschedule) : null;
    if (old && old.shopId === shop.id && getShopState().cart.replaces !== old.id) {
      startCart(shop.id, old.lines.map((l) => ({ itemId: l.itemId, qty: 1 })), { type: "SERVICE_AT_LOCATION", replaces: old.id });
      return;
    }
    if (!serviceLines(shop).length) {
      const first = itemsOf(world, shop.id).find((i) => i.available);
      if (first) startCart(shop.id, [{ itemId: first.id, qty: 1 }], { type: "SERVICE_AT_LOCATION" });
    }
  }, [ready, loaded, shop?.id, reschedule]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => (now ? Array.from({ length: 5 }, (_, i) => istDayOf(now + i * 86_400_000)) : []), [now]);
  if (!shop || !now) {
    return (
      <div style={{ display: "grid", gap: 12 }}>
        <Skeleton h={28} w={240} />
        <Skeleton h={80} />
        <Skeleton h={200} />
      </div>
    );
  }
  const clinic = shop.kind === "clinic";
  const services = cart.shopId === shop.id ? cart.lines.map((l) => world.items[l.itemId]).filter(Boolean) : [];
  const duration = Math.max(15, services.reduce((s, i) => s + (i.minutes ?? 15), 0));
  const fee = services.reduce((s, i) => s + i.price, 0);
  const day = days[dayIndex] ?? days[0];
  const slots = slotsFor(world, shop, day, duration, now, cart.replaces);
  const groups = [
    { name: "Morning", list: slots.filter((s) => s.minutes < 720) },
    { name: "Afternoon", list: slots.filter((s) => s.minutes >= 720 && s.minutes < 1020) },
    { name: "Evening", list: slots.filter((s) => s.minutes >= 1020) }
  ].filter((g) => g.list.length);
  const q = queueOf(world, shop.id, now);
  const open = openLine(shop, now);

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href={clinic ? `/s/${slug}/consult` : `/s/${slug}`} transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <p className="d" style={{ fontSize: 24 }}>
          {cart.replaces ? "Change the time" : services.map((s) => s.name).join(", ") || "Pick a time"}
        </p>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        {shop.name}, {shop.area}, {shop.city}. {inr(fee)}, about {duration} minutes
      </p>
      {clinic && (
        <>
          <div className="card" style={{ marginTop: 14, padding: 14, display: "flex", gap: 12, alignItems: "center" }}>
            <span className="d" aria-hidden style={{ width: 48, height: 48, borderRadius: "50%", background: "#000", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>
              {initials(shop.owner)}
            </span>
            <div style={{ flex: 1, fontSize: 14, lineHeight: 1.4 }}>
              <p style={{ fontWeight: 600, fontSize: 15 }}>{shop.owner}</p>
              <p>Consults at {shop.name}</p>
              <p className="muted">{shop.hours}</p>
            </div>
          </div>
          <Link className="slip" style={{ display: "flex", gap: 12, alignItems: "center", padding: 14, marginTop: 14, textDecoration: "none" }} href={`/s/${slug}/queue`} transitionTypes={["nav-forward"]}>
            <span style={{ flex: 1 }}>
              <b>Join today&apos;s queue</b>
              <br />
              <span className="muted" style={{ fontSize: 14 }}>
                You would be token {q.next}. {q.waiting.length + (q.seeing ? 1 : 0) === 0 ? "Nobody is waiting." : `About ${plural(q.waiting.length + (q.seeing ? 1 : 0), "person", "people")} ahead.`}
              </span>
            </span>
            <span className={`chip ${open.open ? "ok" : "bad"}`}>{open.open ? "Open now" : "Closed"}</span>
          </Link>
          <p style={{ fontWeight: 600, marginTop: 20 }}>Or book a time</p>
        </>
      )}
      <div role="radiogroup" aria-label="Day" style={{ display: "flex", gap: 8, marginTop: clinic ? 10 : 18 }}>
        {days.map((d, i) => {
          const at = atIST(d, 720);
          const [wd, dd] = [new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(at), new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" }).format(at)];
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={i === dayIndex}
              tabIndex={i === dayIndex ? 0 : -1}
              className="shop-day"
              onClick={() => setDayIndex(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  const n = (i + (e.key === "ArrowRight" ? 1 : -1) + days.length) % days.length;
                  setDayIndex(n);
                  (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
                }
              }}
            >
              {i === 0 ? "Today" : wd}
              <br />
              <b className="num" style={{ fontSize: 20 }}>
                {dd}
              </b>
            </button>
          );
        })}
      </div>
      {!groups.length && (
        <p className="muted" style={{ marginTop: 14 }}>
          No times left on this day. Try the next day.
        </p>
      )}
      <div role="radiogroup" aria-label="Time">
        {groups.map((g) => (
          <Fragment key={g.name}>
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              {g.name}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8, marginTop: 6 }}>
              {g.list.map((s) => (
                <button
                  key={s.at}
                  type="button"
                  role="radio"
                  aria-checked={cart.slot === s.at}
                  aria-label={`${shortDate(s.at)}, ${clock(s.minutes)}${s.taken ? ", taken" : ""}`}
                  disabled={s.taken}
                  className="shop-slot num"
                  onClick={() => setCart({ slot: s.at, queue: false })}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Fragment>
        ))}
      </div>
      {clinic && (
        <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
          Please do not share symptoms or health details here. Tell the doctor at your visit.
        </p>
      )}
    </>
  );
}

export function BookDock({ slug }: { slug: string }) {
  const { shop } = useShop(slug);
  const { cart } = useShopState();
  const now = useNow(30_000);
  const ok = shop && cart.shopId === shop.id && cart.lines.length && cart.slot && cart.slot > now;
  if (!ok) {
    return (
      <button type="button" className="btn signal lg" disabled>
        Choose a time
      </button>
    );
  }
  const at = cart.slot as number;
  return (
    <Link className="btn signal lg" href="/checkout" transitionTypes={["nav-forward"]}>
      Book {shortDate(at)}, {clock(Math.round(((at + 330 * 60_000) % 86_400_000) / 60_000))}
    </Link>
  );
}

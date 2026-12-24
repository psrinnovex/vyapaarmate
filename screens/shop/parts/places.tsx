"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/features/app-icon";
import { Flash, useNow, useSnapshot } from "@/features/sync/react";
import { inr, plural, time } from "@/features/sync/format";
import { isService, type Shop, type ShopKind } from "@/features/sync/model";
import { ChipFilter, Icon, Inp, Sheet, Switch, toast } from "@/ui/vm";
import { aheadOf, clock, isActive, itemByKey, itemsOf, kindWord, openLine, orderKey, parseHours, queueOf, stepWord } from "./data";
import { cancelByCustomer, useCatalog, useMine, useShop } from "./hooks";
import { Arrive, Choices, Skeleton } from "./kit";
import { DockPortal } from "./checkout";
import { useOrderToasts } from "./order";
import { ShopBoard } from "./shop-page";
import { PlaceBar, useNearShops } from "./near";
import { SoonHere } from "./soon";
import { ShopPhotoCard } from "./shop-card";
import { FestivalNow } from "./festival";
import { MAX_REACH_KM } from "@/features/geo";
import { LISTING_PROBLEMS, type ListingProblem } from "@/features/support/intake";
import { LangMenu } from "@/features/i18n/picker";
import { setProfile, startCart, useShopState } from "./store";

const back = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" } as const;

// ---------- W04 Find a shop ----------

const filters: { label: string; kinds: ShopKind[] }[] = [
  { label: "All", kinds: [] },
  { label: "Tiffins", kinds: ["tiffin", "kitchen"] },
  { label: "Salons", kinds: ["salon"] },
  { label: "Clinics", kinds: ["clinic"] },
  { label: "Kirana", kinds: ["kirana"] },
  { label: "Bakeries", kinds: ["bakery"] }
];

export function shopHref(shop: Shop) {
  return shop.kind === "clinic" ? `/s/${shop.slug}/consult` : `/s/${shop.slug}`;
}

/** A shop card's status: open till when and how soon, the queue, or why it is closed. */
export function statusLine(shop: Shop, now: number, waiting: number) {
  const open = openLine(shop, now);
  if (!open.open) return { ok: false, text: open.text };
  if (shop.kind === "clinic") return { ok: true, text: `Queue open, ${waiting} waiting` };
  if (shop.kind === "salon") return { ok: true, text: `${open.text}, taking bookings` };
  return { ok: true, text: `${open.text}, ${shop.kind === "kirana" ? "packs" : "ready"} in ${shop.prepMinutes} min` };
}

export function FindShops() {
  const { ready, world } = useCatalog();
  const { profile, loaded } = useShopState();
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(0);
  const [openOnly, setOpenOnly] = useState(true);
  const [choosing, setChoosing] = useState(false);
  // Only the shops whose reach covers this customer (docs/reach.md), nearest first.
  const near = useNearShops(world);
  const shops = useMemo(() => {
    const q = query.trim().toLowerCase();
    const kinds = filters[filter].kinds;
    return near.shops
      .filter(({ shop: s }) => !kinds.length || kinds.includes(s.kind))
      .filter(({ shop: s }) => !openOnly || s.open)
      .filter(({ shop: s }) => !q || [s.name, s.local, s.area, s.city, kindWord[s.kind]].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.shop.open) - Number(a.shop.open) || (a.km ?? 99) - (b.km ?? 99) || a.shop.name.localeCompare(b.shop.name));
  }, [near.shops, query, filter, openOnly]);
  const placeKnown = !!near.here;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }} aria-label="VyapaarMate home">
          <BrandMark size={30} />
          <span className="d" style={{ fontSize: 19, fontStretch: "110%" }}>
            VyapaarMate
          </span>
        </Link>
        <LangMenu iconOnly className="join-lang" />
        {loaded && profile.signedIn ? (
          <Link className="btn ghost sm" href="/me" transitionTypes={["nav-forward"]}>
            <Icon name="user" size={18} />
            {profile.name.split(" ")[0] || "Account"}
          </Link>
        ) : (
          <Link className="btn ghost sm" href="/signin" transitionTypes={["nav-forward"]}>
            Sign in
          </Link>
        )}
      </div>
      <h1 className="d" style={{ fontSize: 34, marginTop: 18 }}>
        Find a shop
      </h1>
      <PlaceBar world={world} open={choosing} setOpen={setChoosing} />
            {near.here && ready && near.soon ? (
        <SoonHere here={near.here} onChange={() => setChoosing(true)} />
      ) : (
        <>
          <Inp
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Shop name or area"
            type="search"
            aria-label="Shop name or area"
            style={{ marginTop: 12, gap: 10, background: "#f2f4f0", borderColor: "#f2f4f0" }}
            pre={<Icon name="search" size={20} />}
          />
          <ChipFilter label="Kind of shop" index={filter} onChange={setFilter} items={filters.map((f) => ({ label: f.label }))} style={{ display: "flex", gap: 6, marginTop: 10, overflowX: "auto", scrollbarWidth: "none" }} />
          <p style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, fontSize: 14 }}>
            <Switch on={openOnly} onChange={setOpenOnly} label="Open now" />
            Open now
          </p>
          <div aria-live="polite">
            {ready && !placeKnown && !near.shops.length && (query.trim() || filter > 0) && (
              <div className="panel" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 12, padding: "14px 16px" }}>
                <p style={{ flex: "1 1 240px", fontSize: 15, lineHeight: 1.5 }}>Choose your area first to see the shops near you</p>
                <button type="button" className="btn out sm" onClick={() => setChoosing(true)}>
                  Choose your area
                </button>
              </div>
            )}
          </div>
          {ready && (
            <FestivalNow
              shops={near.shops.map((n) => n.shop)}
              now={now}
              href={shopHref}
              see={(kind) => {
                setFilter(filters.findIndex((f) => f.kinds.includes(kind)));
                // It is about ordering early, so shops closed at this hour show too.
                setOpenOnly(false);
              }}
            />
          )}
          <div className="shop-grid" style={{ marginTop: 12 }} aria-live="polite">
            {!ready &&
              [0, 1, 2, 3].map((i) => (
                <div key={i} className="shop-card-cell">
                  <Skeleton h={232} style={{ borderRadius: 14 }} />
                </div>
              ))}
            {ready && placeKnown && !near.shops.length && (
              <p className="panel" style={{ padding: "14px 16px", fontSize: 15, lineHeight: 1.5 }}>
                No shops on VyapaarMate reach {near.here?.label === "Your location" ? "your location" : near.here?.label} yet. Each shop serves customers within {MAX_REACH_KM} km or less. A shop&apos;s own link or QR opens from anywhere.
              </p>
            )}
            {ready && near.shops.length > 0 && !shops.length && (
              <p className="panel" style={{ padding: "14px 16px", fontSize: 15 }}>
                No shops match. Try another name{openOnly ? ", or turn off Open now" : ""}.
              </p>
            )}
            <AnimatePresence initial={false}>
              {shops.map(({ shop, km }, i) => (
                <Arrive key={shop.id} id={shop.id} className="shop-card-cell">
                  <ShopPhotoCard shop={shop} km={placeKnown ? km : null} line={statusLine(shop, now, ready ? queueOf(world, shop.id, now).waiting.length : 0)} href={shopHref(shop)} first={i === 0} />
                </Arrive>
              ))}
            </AnimatePresence>
          </div>
        </>
      )}
    </>
  );
}

// ---------- C31 My place in the queue ----------

export function Queue({ slug }: { slug: string }) {
  const router = useRouter();
  const { ready, world, shop } = useShop(slug);
  const { orders } = useMine();
  const local = useShopState();
  const now = useNow(15_000);
  const [leaving, setLeaving] = useState(false);
  const mine = shop ? orders.find((o) => o.shopId === shop.id && !o.slot && isActive(o)) ?? null : null;
  useOrderToasts(mine, shop);
  if (!shop || !ready || !local.loaded || !now) {
    return (
      <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
        <Skeleton h={30} w={220} style={{ background: "#111611" }} />
        <Skeleton h={150} style={{ background: "#111611" }} />
      </div>
    );
  }
  const q = queueOf(world, shop.id, now);
  const consult = itemsOf(world, shop.id).find((i) => i.available);
  const header = (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={{ ...back, color: "#fff" }} href={`/s/${slug}/book`} transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <p className="d" style={{ fontSize: 24, flex: 1, color: "#fff" }}>
          {shop.name} queue
        </p>
        <span style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600 }}>
          <span className="live" />
          Live
        </span>
      </div>
      <p style={{ fontSize: 14, color: "#a6ada3", marginTop: 2 }}>{shop.kind === "clinic" ? `${shop.owner}, today` : "Today"}</p>
    </>
  );
  if (!mine) {
    const ahead = q.waiting.length + (q.seeing ? 1 : 0);
    return (
      <>
        {header}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 22 }}>
          <div className="raised" style={{ padding: 16 }}>
            <p style={{ fontSize: 14, color: "#a6ada3" }}>You would be</p>
            <Flash id={shop.id}>
              <p className="num" style={{ fontSize: 88, lineHeight: 0.9, color: "#1ec926", marginTop: 6 }}>
                {q.next}
              </p>
            </Flash>
          </div>
          <div className="raised" style={{ padding: 16 }}>
            <p style={{ fontSize: 14, color: "#a6ada3" }}>Now seeing</p>
            <p className="num" style={{ fontSize: 88, lineHeight: 0.9, marginTop: 6 }}>
              {q.nowSeeing ?? "–"}
            </p>
          </div>
        </div>
        <div style={{ background: "#fff", color: "#000", borderRadius: 14, padding: 16, marginTop: 12 }}>
          <p className="d" style={{ fontSize: 26 }}>
            {ahead ? `${plural(ahead, "person", "people")} ahead` : "Nobody is waiting"}
          </p>
          <p style={{ fontSize: 15, marginTop: 6 }}>{ahead ? `About ${ahead * (consult?.minutes ?? 15)} minutes if you join now. We send a WhatsApp message when you are next.` : "Join now and go straight in."}</p>
        </div>
        {consult && (
          <div className="raised" style={{ padding: "14px 16px", marginTop: 12, fontSize: 14, lineHeight: 1.5 }}>
            <p style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{consult.name}</span>
              <span className="num" style={{ fontSize: 17 }}>
                {inr(consult.price)}
              </span>
            </p>
            <p style={{ color: "#a6ada3", marginTop: 4 }}>Pay at the desk, or now by UPI. Healthcare services carry no GST.</p>
          </div>
        )}
        <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
          <button
            type="button"
            className="btn signal"
            disabled={!consult || !shop.open}
            onClick={() => {
              if (!consult) return;
              startCart(shop.id, [{ itemId: consult.id, qty: 1 }], { type: "SERVICE_AT_LOCATION", queue: true });
              router.push("/checkout", { transitionTypes: ["nav-forward"] });
            }}
          >
            {shop.open ? "Join the queue" : "The queue is closed now"}
          </button>
          <Link className="btn night" href={`/s/${slug}/best-time`} transitionTypes={["nav-forward"]}>
            Best time to come
          </Link>
        </div>
      </>
    );
  }
  const ahead = aheadOf(world, mine, now);
  const turn = mine.status === "PREPARING";
  const per = Math.max(10, mine.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 15), 0));
  const wait = ahead * per;
  const key = orderKey(mine);
  return (
    <>
      {header}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 22 }}>
        <div className="raised" style={{ padding: 16, position: "relative" }}>
          <img src="/clay/ticket.png" alt="" width={48} height={48} style={{ display: "block", width: 48, height: 48, position: "absolute", right: 10, top: 10, transform: "rotate(-12deg)" }} />
          <p style={{ fontSize: 14, color: "#a6ada3" }}>Your token</p>
          <p className="num" style={{ fontSize: 88, lineHeight: 0.9, color: "#1ec926", marginTop: 6 }}>
            {mine.token}
          </p>
        </div>
        <div className="raised" style={{ padding: 16 }}>
          <p style={{ fontSize: 14, color: "#a6ada3" }}>Now seeing</p>
          <Flash id={q.seeing?.id ?? "none"}>
            <p className="num" style={{ fontSize: 88, lineHeight: 0.9, marginTop: 6 }}>
              {q.nowSeeing ?? "–"}
            </p>
          </Flash>
        </div>
      </div>
      <Flash id={mine.id} className="block">
        <div style={{ background: "#fff", color: "#000", borderRadius: 14, padding: 16, marginTop: 12 }} aria-live="polite">
          <p className="d" style={{ fontSize: 26 }}>
            {turn ? "It's your turn. Go in now." : mine.status === "NEW" ? "Waiting for the clinic to confirm" : ahead === 0 ? "You're next" : `${plural(ahead, "person", "people")} ahead of you`}
          </p>
          <p style={{ fontSize: 15, marginTop: 6 }}>
            {turn ? `${shop.owner} is ready for you.` : `About ${wait || 5} minutes. Come back by ${time(now + Math.max(5, wait) * 60_000)}. We will send a WhatsApp message when you are next.`}
          </p>
          <div style={{ display: "flex", gap: 6, marginTop: 14 }} aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: i < 5 - Math.min(ahead, 5) ? "#06702a" : "#dfe3dc", transition: "background-color var(--t3) var(--ease)" }} />
            ))}
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
            {stepWord(shop.kind, mine.status, mine.type)}
          </p>
        </div>
      </Flash>
      <div className="raised" style={{ padding: "14px 16px", marginTop: 12, fontSize: 14, lineHeight: 1.5 }}>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Consultation fee</span>
          <span className="num" style={{ fontSize: 17 }}>
            {inr(mine.total)}
          </span>
        </p>
        <p style={{ color: "#a6ada3", marginTop: 4 }}>{mine.pay === "COMPLETED" ? "Paid by UPI. Show your token at the desk." : "Pay at the desk, or now by UPI. Healthcare services carry no GST."}</p>
      </div>
      <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
        {mine.pay === "PENDING" && (
          <Link className="btn signal" href={`/checkout/pay?order=${key}`} transitionTypes={["nav-forward"]}>
            Pay {inr(mine.total)} now by UPI
          </Link>
        )}
        <Link className="btn night" href={`/booking/${key}`} transitionTypes={["nav-forward"]}>
          Booking details
        </Link>
        {(mine.status === "NEW" || mine.status === "ACCEPTED") && (
          <button type="button" className="btn night" onClick={() => setLeaving(true)}>
            Leave the queue
          </button>
        )}
      </div>
      <Sheet open={leaving} onClose={() => setLeaving(false)} label="Leave the queue?">
        <p className="d" style={{ fontSize: 26 }}>
          Leave the queue?
        </p>
        <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>
          Token {mine.token} goes to the next person. You can join again later.
        </p>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className="btn danger lg"
            onClick={async () => {
              const r = await cancelByCustomer(mine, "left the queue", true);
              setLeaving(false);
              if (!r.ok) return toast(r.error, { tone: "bad" });
              toast(`You left the queue. Token ${mine.token} is free.`, { tone: "ok" });
              router.push("/me/bookings", { transitionTypes: ["nav-forward"] });
            }}
          >
            Leave the queue
          </button>
          <button type="button" className="btn out lg" data-autofocus onClick={() => setLeaving(false)}>
            Stay in the queue
          </button>
        </div>
      </Sheet>
    </>
  );
}

// ---------- C32 Best time to visit ----------

export function BestTime({ slug }: { slug: string }) {
  const router = useRouter();
  const { world, shop } = useShop(slug);
  const now = useNow(60_000);
  if (!shop || !now) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  const days = world.history.filter((d) => d.shopId === shop.id);
  const ranges = parseHours(shop.hours);
  const hours: number[] = [];
  for (const r of ranges) for (let h = Math.floor(r.from / 60); h < Math.ceil(r.to / 60); h++) if (!hours.includes(h)) hours.push(h);
  const avg = (h: number) => (days.length ? days.reduce((s, d) => s + (d.hours[h] ?? 0), 0) / days.length : 0);
  const per = (isService(shop.kind) ? itemsOf(world, shop.id)[0]?.minutes : shop.prepMinutes) ?? 15;
  const waits = hours.map((h) => ({ h, wait: Math.max(5, Math.round((avg(h) * per) / 2 / 5) * 5) }));
  const nowHour = Math.floor(((now + 330 * 60_000) % 86_400_000) / 3_600_000);
  const later = waits.filter((w) => w.h >= nowHour);
  const pool = later.length ? later : waits;
  const best = pool.reduce((a, b) => (b.wait < a.wait ? b : a), pool[0]);
  const worst = waits.reduce((a, b) => (b.wait > a.wait ? b : a), waits[0]);
  const max = Math.max(...waits.map((w) => w.wait), 1);
  const clinic = shop.kind === "clinic";
  if (!best) return <p style={{ marginTop: 20 }}>No opening hours to show</p>;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href={clinic ? `/s/${slug}/queue` : `/s/${slug}`} transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          {shop.name}
        </p>
      </div>
      <img src="/clay/alarm_clock.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72, marginTop: 6 }} />
      <h1 className="d" style={{ fontSize: 28, marginTop: 10 }}>
        Quietest time {later.length ? "today" : "tomorrow"}: {clock(best.h * 60)} to {clock(best.h * 60 + 60)}
      </h1>
      <p style={{ fontSize: 16, marginTop: 8 }}>
        About a {best.wait}-minute wait then, against {worst.wait} minutes at {clock(worst.h * 60)} on most days.
      </p>
      <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 110, marginTop: 16 }} role="img" aria-label={`Expected wait by hour. Quietest at ${clock(best.h * 60)}, busiest at ${clock(worst.h * 60)}.`}>
        {waits.map((w) => (
          <div key={w.h} style={{ flex: 1, display: "grid", gap: 3, justifyItems: "center", minWidth: 0 }}>
            <span style={{ width: "100%", height: Math.max(6, (w.wait / max) * 80), borderRadius: "4px 4px 0 0", background: w.h === best.h ? "#1ec926" : "#000", opacity: w.h < nowHour && later.length ? 0.35 : 1 }} />
            <span className="muted" style={{ fontSize: 10.5 }}>
              {clock(w.h * 60, false).replace(":00", "")}
            </span>
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
        Expected wait by time of arrival. Green is quietest; faded hours have passed.
      </p>
      <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 14, lineHeight: 1.5 }}>
        This is an estimate from the {clinic ? "clinic" : "shop"}&apos;s past {days.length} days, updated as {clinic ? "tokens are called" : "orders come in"}. It never uses anyone&apos;s health details.
      </div>
      <DockPortal>
        <Link className="btn signal lg" style={{ width: "100%" }} href={clinic ? `/s/${slug}/queue` : isService(shop.kind) ? `/s/${slug}/book` : `/s/${slug}`} transitionTypes={["nav-forward"]}>
          {clinic ? `Join the queue for ${clock(best.h * 60)}` : isService(shop.kind) ? `Book around ${clock(best.h * 60)}` : `Order for ${clock(best.h * 60)}`}
        </Link>
        <button type="button" className="btn ghost sm" style={{ width: "100%" }} onClick={() => router.push(clinic ? `/s/${slug}/queue` : `/s/${slug}`, { transitionTypes: ["nav-back"] })}>
          Not today
        </button>
      </DockPortal>
    </>
  );
}

// ---------- W23 Report this listing ----------


export function ReportListing({ slug, item }: { slug: string; item?: string }) {
  const router = useRouter();
  const { world, shop } = useShop(slug);
  const [reason, setReason] = useState<ListingProblem | null>(null);
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!shop) return <Skeleton h={300} style={{ marginTop: 20 }} />;
  const thing = item ? itemByKey(world, shop.id, item) : null;
  const send = async () => {
    if (!reason) {
      setError("Choose what's wrong.");
      (document.querySelector('[role="radiogroup"] [role="radio"]') as HTMLElement | null)?.focus();
      return;
    }
    if (busy) return;
    setBusy(true);
    // The VyapaarMate team gets it as a ticket; the business doesn't see who sent it.
    const res = await fetch("/api/v2/intake/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shopId: shop.id, itemId: thing?.id ?? null, problem: reason, detail }) }).catch(() => null);
    const data = res ? ((await res.json().catch(() => ({}))) as { ticket?: string; error?: string }) : {};
    setBusy(false);
    if (!res?.ok || !data.ticket) return setError(data.error ?? "That didn't send. Check your internet and try again.");
    const id = data.ticket;
    setProfile((p) => ({ tickets: [{ id, subject: `Listing: ${reason}`, shop: shop.name, detail: `${thing ? `${thing.name}. ` : ""}${detail.trim()}`, at: Date.now() }, ...p.tickets] }));
    toast(`Report sent. Your ticket is ${id}.`, { tone: "ok", ms: 4500 });
    router.push(`/s/${slug}`, { transitionTypes: ["nav-back"] });
  };
  return (
    <div data-form>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href={`/s/${slug}`} transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Report this listing
        </p>
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        {shop.name}
        {thing ? `, ${thing.name}` : ""}
      </p>
      <p style={{ fontWeight: 600, marginTop: 16 }}>What&apos;s wrong?</p>
      <Choices label="What's wrong?" options={LISTING_PROBLEMS.map((p) => ({ value: p, title: p }))} value={reason} onChange={(v) => (setReason(v), setError(null))} style={{ marginTop: 8 }} />
      {error && (
        <p className="field-error" role="alert" style={{ marginTop: 6 }}>
          {error}
        </p>
      )}
      <label className="lbl" style={{ marginTop: 14 }}>
        Details (optional)
        <Inp value={detail} onChange={(e) => setDetail(e.target.value)} multiline maxLength={500} style={{ height: 72, alignItems: "flex-start" }} />
      </label>
      <DockPortal>
        <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%" }} onClick={send} aria-busy={busy}>
          Send report
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
          You get a ticket number. Serious issues are checked within 3 hours.
        </p>
      </DockPortal>
    </div>
  );
}

// ---------- W26 Offline ----------

export function Offline() {
  const router = useRouter();
  const snap = useSnapshot();
  const { profile, loaded } = useShopState();
  const { orders } = useMine();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    const t = window.setTimeout(set, 0);
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  const shop = loaded && profile.lastShop ? Object.values(snap.world.shops).find((s) => s.slug === profile.lastShop) ?? null : null;
  const last = orders[0] ?? null;
  const lastShop = last ? snap.world.shops[last.shopId] : null;
  const target = shop ? `/s/${shop.slug}` : "/shops";
  return (
    <>
      <div className={`chip ${online ? "ok" : "wait"}`} role="status">
        <Icon name={online ? "check" : "wifioff"} size={16} />
        {online ? "Back online" : "Offline"}
      </div>
      <h1 className="d" style={{ fontSize: 34, marginTop: 18 }}>
        {online ? "You're back online" : "No internet right now"}
      </h1>
      <p style={{ fontSize: 16, marginTop: 10 }}>{shop ? "This shop page was saved on your phone, so you can still see the menu and your last order." : "Pages you opened were saved on your phone, so you can still see them."}</p>
      {(shop || last) && (
        <div className="card" style={{ padding: 14, marginTop: 18 }}>
          {(shop ?? lastShop) && <ShopBoard shop={(shop ?? lastShop) as Shop} size={14} />}
          {last && lastShop && (
            <>
              <p style={{ marginTop: 10 }}>
                <b>Your last order:</b> #{last.token}, {stepWord(lastShop.kind, last.status, last.type).toLowerCase()}
              </p>
              <p className="muted" style={{ fontSize: 14 }}>
                As of {time(last.updatedAt)}
              </p>
            </>
          )}
        </div>
      )}
      <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 14, lineHeight: 1.5 }}>
        Ordering and paying need the internet. We&apos;ll reconnect by ourselves.
      </div>
      <DockPortal>
        <button
          type="button"
          className="btn ink lg"
          style={{ width: "100%" }}
          onClick={() => {
            if (typeof navigator !== "undefined" && !navigator.onLine) toast("Still offline. We'll keep trying.", { tone: "info" });
            else router.push(target, { transitionTypes: ["nav-forward"] });
          }}
        >
          Try again
        </button>
      </DockPortal>
    </>
  );
}

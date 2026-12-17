"use client";

import Link, { useRouter } from "@/ui/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Act, Icon, Inp, Sheet, Switch, toast } from "@/ui/vm";
import { useClient, useSnapshot } from "@/features/sync/react";
import { date, inr, phone as phoneText, time, weekday } from "@/features/sync/format";
import { cleanPhone, phonePattern, type Order, type World } from "@/features/sync/model";
import { COUNTER_SHOP, Connecting, FlashOnChange, SALON_SHOP, findOrder, useClock, useKeys } from "./live";
import { useLocal } from "./local-store";
import { typedMobile } from "@/screens/join/parts/checks";
import { useAccount } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import {
  DAYS,
  DAY_WORD,
  bookings,
  clock,
  hoursOn,
  istMidnight,
  istMinutes,
  newPerson,
  onLeave,
  salonStore,
  serviceMinutes,
  serviceName,
  staffFor,
  summary,
  toMin,
  type DayHours,
  type Person,
  type Salon,
  type TimeOff
} from "./salon";

const ROW = 64;
const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };

function bookingState(o: Order, now: number) {
  if (o.status === "DELIVERED") return { word: "Done", cls: "chip ok" };
  if (o.status === "PREPARING") return { word: "In the chair", cls: "chip new" };
  if (o.status === "NEW") return { word: "Asks to book", cls: "chip new" };
  if (o.status === "CANCELLED") return { word: o.cancelReason === "No-show" ? "No-show" : "Cancelled", cls: "chip bad" };
  if (now && o.slot && now > o.slot + 5 * 60_000) return { word: "Running late", cls: "chip wait" };
  return { word: "Confirmed", cls: "chip ok" };
}

function useBookingStep() {
  const client = useClient();
  return (o: Order, to: "ACCEPTED" | "PREPARING" | "DELIVERED" | "CANCELLED", reason?: string) => {
    if (to === "PREPARING" && o.status === "NEW" && !client.mutate("order.status", { orderId: o.id, status: "ACCEPTED" }).ok) return false;
    const r = client.mutate("order.status", { orderId: o.id, status: to, reason });
    if (r.ok) toast(to === "ACCEPTED" ? `Booking for ${o.customer} confirmed` : to === "PREPARING" ? `${o.customer} is in the chair` : to === "DELIVERED" ? `${o.customer}: done` : `Booking ${reason === "No-show" ? "marked no-show" : "cancelled"}`, { tone: "ok" });
    return r.ok;
  };
}

// ---------- add a walk-in (salon) ----------

function WalkIn({ open, onClose, world, salon, now }: { open: boolean; onClose: () => void; world: World; salon: Salon; now: number }) {
  const client = useClient();
  const services = Object.values(world.items).filter((i) => i.shopId === SALON_SHOP && i.available);
  const shop = world.shops[SALON_SHOP];
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState("");
  const [who, setWho] = useState("");
  const [slot, setSlot] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const phoneRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const base = Math.ceil((now || 0) / (15 * 60_000)) * 15 * 60_000;
  const slots = Array.from({ length: 12 }, (_, i) => base + i * 15 * 60_000);
  const working = salon.people.filter((p) => {
    const h = hoursOn(p, base);
    return h && istMinutes(base) < h.end;
  });
  const check = (field: "name" | "phone") => {
    const e = { ...errors };
    if (field === "name") e.name = name.trim().length < 2 ? "Add the customer's name." : "";
    if (field === "phone") e.phone = phonePattern.test(cleanPhone(phone)) ? "" : "Enter a 10-digit mobile number for the WhatsApp reminder.";
    setErrors(e);
    return !e[field];
  };
  const submit = () => {
    const okName = check("name");
    const e = { name: name.trim().length < 2 ? "Add the customer's name." : "", phone: phonePattern.test(cleanPhone(phone)) ? "" : "Enter a 10-digit mobile number for the WhatsApp reminder." };
    setErrors(e);
    if (!okName || e.name) return nameRef.current?.focus();
    if (e.phone) return phoneRef.current?.focus();
    const item = service || services[0]?.id;
    if (!shop || !item) return;
    const placed = client.mutate("order.place", {
      shopId: SALON_SHOP,
      customer: { name: name.trim(), phone, updates: true, offers: false },
      type: "SERVICE_AT_LOCATION",
      lines: [{ itemId: item, qty: 1 }],
      slot: slot || slots[0],
      method: "CASH"
    });
    if (!placed.ok) return;
    const orderId = `o_${placed.id}`;
    client.mutate("order.status", { orderId, status: "ACCEPTED" });
    const person = who || working[0]?.id || salon.people[0]?.id;
    if (person) salonStore.set((s) => ({ ...s, assigned: { ...s.assigned, [orderId]: person } }));
    const withWhom = salon.people.find((p) => p.id === person)?.name;
    toast(`${name.trim()} booked at ${time(slot || slots[0])}${withWhom ? ` with ${withWhom}` : ""}`, { tone: "ok" });
    setName("");
    setPhone("");
    setErrors({});
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} label="Add walk-in" dialog>
      <p className="d" style={{ fontSize: 26 }}>
        Add walk-in
      </p>
      <div data-form style={{ display: "grid", gap: 12, marginTop: 12 }}>
        <label className="lbl">
          Name
          <Inp ref={nameRef} data-autofocus value={name} invalid={!!errors.name} autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={() => name && check("name")} />
          {errors.name && (
            <span className="field-error" role="alert">
              {errors.name}
            </span>
          )}
        </label>
        <label className="lbl">
          Mobile number
          <Inp ref={phoneRef} type="tel" inputMode="tel" autoComplete="off" placeholder="98765 43210" pre={<span className="muted">+91</span>} value={phone} invalid={!!errors.phone} onChange={(e) => setPhone(typedMobile(e.target.value))} onBlur={() => phone && check("phone")} />
          {errors.phone && (
            <span className="field-error" role="alert">
              {errors.phone}
            </span>
          )}
        </label>
        <label className="lbl">
          Service
          <span className="inp">
            <select value={service} onChange={(e) => setService(e.target.value)} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}, {s.minutes} min, {inr(s.price)}
                </option>
              ))}
            </select>
          </span>
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <label className="lbl">
            With
            <span className="inp">
              <select value={who} onChange={(e) => setWho(e.target.value)} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
                {(working.length ? working : salon.people).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="lbl">
            Time
            <span className="inp">
              <select value={slot} onChange={(e) => setSlot(Number(e.target.value))} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
                {slots.map((s, i) => (
                  <option key={s} value={i ? s : 0}>
                    {i ? time(s) : `Now, ${time(s)}`}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>
        <button type="button" className="btn signal lg" data-submit onClick={submit}>
          Add walk-in
        </button>
      </div>
    </Sheet>
  );
}

// ---------- B20 bookings calendar ----------

/**
 * Bookings belong to salons and clinics. Any other business (a tiffin shop, a bakery) sees what it
 * has instead, never another shop's calendar.
 */
export function BookingsOnly({ children }: { children: React.ReactNode }) {
  const world = useSnapshot().world;
  const shop = world.shops[COUNTER_SHOP];
  if (!shop) return <Connecting />;
  if (shop.kind === "salon" || shop.kind === "clinic") return <>{children}</>;
  return (
    <div style={{ maxWidth: 560 }}>
      <h1 className="d" style={{ fontSize: "32px" }}>
        Bookings
      </h1>
      <p style={{ marginTop: "10px" }}>{shop.name} takes orders, not bookings. Bookings with a time and a person are for salons and clinics</p>
      <Link className="btn signal" href="/console/orders" style={{ marginTop: "16px" }}>
        Go to orders
      </Link>
    </div>
  );
}

export function BookingsCalendar() {
  const { world, ready } = useSnapshot();
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const reduce = useReducedMotion();
  const shop = world.shops[SALON_SHOP];
  const [week, setWeek] = useState(false);
  const [walkIn, setWalkIn] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const midnight = now ? istMidnight(now) : 0;
  const all = useMemo(() => bookings(world).sort((a, b) => (a.slot ?? a.createdAt) - (b.slot ?? b.createdAt)), [world]);
  const today = all.filter((o) => midnight && (o.slot ?? o.createdAt) >= midnight && (o.slot ?? o.createdAt) < midnight + 86_400_000);
  useKeys({ n: () => setWalkIn(true) });

  // Rows cover the salon's day and every booking in it, in half hours.
  let startMin = 10 * 60;
  let endMin = 20 * 60 + 30;
  for (const o of today) {
    const m = istMinutes(o.slot ?? o.createdAt);
    startMin = Math.min(startMin, Math.floor(m / 30) * 30);
    endMin = Math.max(endMin, Math.ceil((m + serviceMinutes(world, o)) / 30) * 30);
  }
  endMin = Math.min(endMin, 24 * 60);
  const rows = Math.max(10, (endMin - startMin) / 30);
  const nowTop = now ? ((istMinutes(now) - startMin) / 30) * ROW : -1;

  useEffect(() => {
    if (!ready || week || !now || !scroller.current) return;
    scroller.current.scrollTop = Math.max(0, nowTop - ROW * 2);
    // Only on first show of the day view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, week, now > 0]);

  const title = now ? `Bookings, ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" }).format(now)}` : "Bookings";

  return (
    <>
      <div className="live-stack" style={{ display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
        <div className="board">
          <span className="loc" style={{ fontSize: "16px" }}>
            {shop?.local ?? "ಗ್ಲೋ ಸಲೂನ್"}
          </span>
          <span className="en" style={{ fontSize: "16px" }}>
            {shop?.name ?? "Glow Salon"}
          </span>
        </div>
        <h1 className="d" style={{ fontSize: "30px", flex: "1", marginLeft: "8px", minWidth: 240 }}>
          {title}
        </h1>
        <span style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", fontWeight: "600" }}>
          <span className="live" />
          Live
        </span>
        <div role="radiogroup" aria-label="View" style={{ display: "inline-flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px" }}>
          {["Day", "Week"].map((v, i) => {
            const on = (i === 1) === week;
            return (
              <button key={v} type="button" role="radio" aria-checked={on} onClick={() => setWeek(i === 1)} style={on ? { padding: "8px 14px", borderRadius: "7px", background: "#fff", fontWeight: "600", border: 0, font: "inherit" } : { padding: "8px 14px", color: "#5b6259", fontWeight: "600", background: "transparent", border: 0, font: "inherit" }}>
                {v}
              </button>
            );
          })}
        </div>
        <Link className="btn out" href="/console/staff/hours?who=new" transitionTypes={["nav-forward"]}>
          Add person
        </Link>
        <button type="button" className="btn signal" onClick={() => setWalkIn(true)} title="Add walk-in (N)">
          <Icon name="plus" size={18} />
          Add walk-in
        </button>
      </div>
      {!ready || !now ? (
        <Connecting />
      ) : week ? (
        <WeekList world={world} salon={salon} all={all} midnight={midnight} now={now} />
      ) : !salon.people.length ? (
        <div className="panel" style={{ padding: "16px", marginTop: "16px", maxWidth: 520 }}>
          <p style={{ fontWeight: 600 }}>Add the people who take bookings</p>
          <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
            Each person gets a column here, with their own hours and time off
          </p>
          <Link className="btn ink sm" href="/console/staff/hours?who=new" transitionTypes={["nav-forward"]} style={{ marginTop: 12 }}>
            Add a person
          </Link>
        </div>
      ) : (
        <div className="cal-wrap" ref={scroller} style={{ ["--cols" as string]: salon.people.length }}>
          <div className="cal-grid cal-head">
            <div />
            {salon.people.map((p) => {
              const h = hoursOn(p, now);
              const leave = onLeave(p, now);
              const n = today.filter((o) => staffFor(o, salon) === p.id).length;
              return (
                <p key={p.id} style={{ padding: "10px 12px", fontWeight: "600", borderLeft: "1px solid #dfe3dc" }}>
                  <Link href={`/console/staff/hours?who=${p.id}`} style={{ color: "inherit", textDecoration: "none" }} title={`${p.name}'s hours`}>
                    {p.name}
                  </Link>{" "}
                  <span className="muted" style={{ fontWeight: "400", fontSize: "13px" }}>
                    {leave ? `On leave, ${leave.why.toLowerCase()}` : !h ? "Off today" : h.end < 20 * 60 ? `On leave after ${clock(h.h.end, true)} ${h.end < 720 ? "am" : "pm"}` : `${n} ${n === 1 ? "booking" : "bookings"}`}
                  </span>
                </p>
              );
            })}
          </div>
          <div className="cal-grid" style={{ position: "relative", height: rows * ROW }}>
            <div style={{ display: "grid", gridTemplateRows: `repeat(${rows}, ${ROW}px)` }} className="num muted">
              {Array.from({ length: rows }, (_, i) => {
                const m = startMin + i * 30;
                return (
                  <span key={i} style={{ fontSize: "15px" }}>
                    {`${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`}
                  </span>
                );
              })}
            </div>
            {salon.people.map((p) => {
              const h = hoursOn(p, now);
              const leaveFrom = !h ? startMin : h.end;
              const mine = today.filter((o) => staffFor(o, salon) === p.id);
              return (
                <div key={p.id} style={{ position: "relative", borderLeft: "1px solid #dfe3dc", background: `repeating-linear-gradient(#fff 0 ${ROW - 1}px, #eef1ec ${ROW - 1}px ${ROW}px)` }}>
                  {leaveFrom < startMin + rows * 30 && (
                    <div style={{ position: "absolute", top: Math.max(0, ((leaveFrom - startMin) / 30) * ROW), left: 0, right: 0, bottom: 0, background: "repeating-linear-gradient(135deg, #f2f4f0 0 10px, #fff 10px 20px)", display: "flex", alignItems: "center", justifyContent: "center", color: "#5b6259", fontWeight: "600" }}>
                      {h ? "On leave" : "Off today"}
                    </div>
                  )}
                  <AnimatePresence initial={false}>
                    {mine.map((o) => {
                      const at = o.slot ?? o.createdAt;
                      const top = ((istMinutes(at) - startMin) / 30) * ROW + 2;
                      const height = Math.max(ROW - 4, (serviceMinutes(world, o) / 30) * ROW - 4);
                      const st = bookingState(o, now);
                      const dark = o.status === "PREPARING";
                      const doneStyle = o.status === "DELIVERED";
                      const style = dark ? { background: "#000", color: "#fff" } : doneStyle ? { background: "#f2f4f0" } : { border: o.status === "NEW" ? "2px dashed #000" : "2px solid #000", background: "#fff" };
                      const end = at + serviceMinutes(world, o) * 60_000;
                      return (
                        <motion.div key={o.id} layout={!reduce} initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={SPRING} style={{ position: "absolute", top, left: 0, right: 0, height }}>
                          <Link className="cal-block" href={`/console/bookings/${o.id}`} transitionTypes={["nav-forward"]} style={{ ...style, inset: 0, top: 0, height: "100%" }} aria-label={`${serviceName(o)}, ${o.customer}, ${time(at)}, ${st.word}`}>
                            <b>{serviceName(o)}</b>{" "}
                            <FlashOnChange value={st.word} style={{ fontSize: "13px", color: dark ? "#1ec926" : undefined }} className={dark ? "" : st.word === "Running late" || st.word === "Asks to book" ? `${st.cls}` : "muted"}>
                              {st.word === "Confirmed" ? "" : st.word}
                            </FlashOnChange>
                            <br />
                            <span style={{ fontSize: "14px" }}>
                              {o.customer}
                              {height > ROW ? `, ${time(at)} to ${time(end)}` : ""}
                            </span>
                            {o.pay === "COMPLETED" && height > ROW && (
                              <>
                                <br />
                                <span className="chip ok" style={{ height: "22px", marginTop: "6px" }}>
                                  Fee paid by {o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "online payment" : "cash"}
                                </span>
                              </>
                            )}
                          </Link>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              );
            })}
            {nowTop >= 0 && nowTop <= rows * ROW && (
              <div aria-label={`Now, ${time(now)}`} role="img" style={{ position: "absolute", left: "64px", right: "0", top: nowTop, borderTop: "2px solid #c21f1f", transition: "top 600ms var(--ease)", pointerEvents: "none" }}>
                <span style={{ position: "absolute", left: "-8px", top: "-6px", width: "10px", height: "10px", borderRadius: "50%", background: "#c21f1f" }} />
              </div>
            )}
          </div>
        </div>
      )}
      <WalkIn open={walkIn} onClose={() => setWalkIn(false)} world={world} salon={salon} now={now} />
    </>
  );
}

function WeekList({ world, salon, all, midnight, now }: { world: World; salon: Salon; all: Order[]; midnight: number; now: number }) {
  const days = Array.from({ length: 7 }, (_, i) => midnight + i * 86_400_000);
  return (
    <div style={{ marginTop: 20, display: "grid", gap: 16 }}>
      {days.map((d) => {
        const list = all.filter((o) => (o.slot ?? o.createdAt) >= d && (o.slot ?? o.createdAt) < d + 86_400_000);
        return (
          <section key={d}>
            <p style={{ fontWeight: 600, borderBottom: "1px solid #dfe3dc", paddingBottom: 6 }}>
              {weekday(d + 43_200_000)} {date(d + 43_200_000)}{" "}
              <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>
                {list.length ? `${list.length} ${list.length === 1 ? "booking" : "bookings"}` : "No bookings yet"}
              </span>
            </p>
            {list.map((o) => {
              const st = bookingState(o, now);
              return (
                <Link key={o.id} href={`/console/bookings/${o.id}`} transitionTypes={["nav-forward"]} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid #eef1ec", textDecoration: "none", color: "inherit", alignItems: "center", flexWrap: "wrap" }}>
                  <span className="num" style={{ width: 80, fontSize: 18 }}>
                    {time(o.slot ?? o.createdAt)}
                  </span>
                  <span style={{ flex: 1 }}>
                    <b>{serviceName(o)}</b>, {o.customer}
                    {salon.people.some((p) => p.id === staffFor(o, salon)) && <span className="muted"> with {salon.people.find((p) => p.id === staffFor(o, salon))?.name}</span>}
                  </span>
                  <span className={st.cls}>{st.word}</span>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {serviceMinutes(world, o)} min
                  </span>
                </Link>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

// ---------- B21 booking ----------

function useBookingParam(world: World, now: number) {
  const { id } = useParams<{ id: string }>();
  return findOrder(world, SALON_SHOP, id, (o) => (o.status === "ACCEPTED" || o.status === "NEW" || o.status === "PREPARING") && (!now || (o.slot ?? 0) > now - 60 * 60_000));
}

export function BookingBody() {
  const { world, ready } = useSnapshot();
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const order = useBookingParam(world, now);
  const [note, setNote] = useState<string | null>(null);
  if (!ready) return <Connecting />;
  if (!order) return <p style={{ padding: "20px 0" }}>This booking is not on this device</p>;
  const st = bookingState(order, now);
  const at = order.slot ?? order.createdAt;
  const end = at + serviceMinutes(world, order) * 60_000;
  const person = salon.people.find((p) => p.id === staffFor(order, salon));
  const customer = world.customers[order.customerId];
  const saved = salon.notes[order.id] ?? order.note;
  const value = note ?? saved;
  const visits = customer?.orders ?? 1;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back to bookings" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/bookings" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          Booking
        </h1>
        <FlashOnChange value={st.word} className={st.cls}>
          {st.word}
        </FlashOnChange>
      </div>
      <p className="num" style={{ fontSize: "44px", lineHeight: "1", marginTop: "12px" }}>
        {time(at).replace(/ (am|pm)$/, "")} to {time(end)}
      </p>
      <p className="d" style={{ fontSize: "20px", marginTop: "4px" }}>
        {new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" }).format(at)}
      </p>
      <div style={{ marginTop: "14px", fontSize: "15px" }}>
        {[
          ["Customer", order.phone ? `${order.customer}, ${phoneText(order.phone)}` : order.customer],
          ["Service", serviceName(order)],
          ["With", person?.name ?? "Anyone free"],
          ["Price", null],
          ["Booked", `${order.customer === "Walk-in" ? "At the desk" : "Online"}, ${date(order.createdAt).replace(/ \d{4}$/, "")}`]
        ].map(([k, v]) => (
          <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
            <span className="muted">{k}</span>
            <span style={{ textAlign: "right" }}>
              {k === "Price" ? (
                <>
                  <b className="num" style={{ fontSize: "17px" }}>
                    {inr(order.total)}
                  </b>
                  , <FlashOnChange value={order.pay}>{order.pay === "COMPLETED" ? `paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}` : order.pay === "REFUNDED" ? "refunded" : "pay at the salon"}</FlashOnChange>
                </>
              ) : (
                v
              )}
            </span>
          </p>
        ))}
      </div>
      <label className="lbl" style={{ marginTop: "14px" }}>
        Note for the stylist
        <Inp
          multiline
          rows={2}
          value={value}
          placeholder={`${visits > 1 ? `${visits}th visit. ` : ""}Anything the stylist should know`}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => {
            if (note === null || note === saved) return;
            salonStore.set((s) => ({ ...s, notes: { ...s.notes, [order.id]: note.trim() } }));
            toast("Note saved for the stylist", { tone: "ok" });
            setNote(null);
          }}
          style={{ height: "72px" }}
        />
      </label>
      <BookingActions order={order} />
    </>
  );
}

function BookingActions({ order }: { order: Order }) {
  const step = useBookingStep();
  const router = useRouter();
  const open = order.status === "NEW" || order.status === "ACCEPTED";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", marginTop: "14px" }}>
      {order.phone ? (
        <a className="btn out sm" style={{ width: "100%" }} href={`tel:+91${order.phone}`}>
          <Icon name="phone" size={18} />
          Call
        </a>
      ) : (
        <button type="button" className="btn out sm" style={{ width: "100%" }} aria-disabled="true" title="No number on this bill">
          <Icon name="phone" size={18} />
          Call
        </button>
      )}
      <button type="button" className="btn out sm" style={{ width: "100%" }} aria-disabled={!open} onClick={() => toast("Moving a booking to another time comes in a later update, cancel it and add it again for now", { tone: "info", ms: 5000 })}>
        Move
      </button>
      <button type="button" className="btn out sm" style={{ width: "100%" }} aria-disabled={!open} onClick={() => step(order, "CANCELLED", "No-show") && router.push("/console/bookings", { transitionTypes: ["nav-back"] })}>
        No-show
      </button>
    </div>
  );
}

export function BookingDock() {
  const { world } = useSnapshot();
  const now = useClock(30_000);
  const order = useBookingParam(world, now);
  const step = useBookingStep();
  const router = useRouter();
  const [cancel, setCancel] = useState(false);
  const primary = !order
    ? null
    : order.status === "NEW"
      ? { label: "Confirm booking", to: "ACCEPTED" as const, key: "a" }
      : order.status === "ACCEPTED"
        ? { label: "Start service", to: "PREPARING" as const, key: "s" }
        : order.status === "PREPARING"
          ? { label: "Mark done", to: "DELIVERED" as const, key: "d" }
          : null;
  useKeys({
    a: () => order?.status === "NEW" && step(order, "ACCEPTED"),
    s: () => order?.status === "ACCEPTED" && step(order, "PREPARING"),
    d: () => order?.status === "PREPARING" && step(order, "DELIVERED")
  });
  if (!order) return null;
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      {primary ? (
        <button type="button" className="btn ink lg" style={{ width: "100%" }} title={`${primary.label} (${primary.key.toUpperCase()})`} onClick={() => step(order, primary.to)}>
          {primary.label}
        </button>
      ) : (
        <Link className="btn out lg" href="/console/bookings" transitionTypes={["nav-back"]} style={{ width: "100%" }}>
          Back to bookings
        </Link>
      )}
      {(order.status === "NEW" || order.status === "ACCEPTED") && (
        <button type="button" className="btn ghost sm" style={{ width: "100%", color: "#c21f1f" }} onClick={() => setCancel(true)}>
          Cancel booking
        </button>
      )}
      <Sheet open={cancel} onClose={() => setCancel(false)} label="Cancel booking">
        <p className="d" style={{ fontSize: 26 }}>
          Cancel {order.customer}&apos;s booking?
        </p>
        <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
          {serviceName(order)} at {time(order.slot ?? order.createdAt)}. They get a WhatsApp message with the reason.
        </p>
        <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
          {["The customer asked", "The stylist is unwell", "We're closing early"].map((r, i) => (
            <button key={r} type="button" className="btn out" data-autofocus={i === 0 ? "" : undefined} onClick={() => step(order, "CANCELLED", r) && (setCancel(false), router.push("/console/bookings", { transitionTypes: ["nav-back"] }))}>
              {r}
            </button>
          ))}
          <button type="button" className="btn ghost" onClick={() => setCancel(false)}>
            Keep the booking
          </button>
        </div>
      </Sheet>
    </div>
  );
}

// ---------- B22 staff hours ----------

function DayRow({ k, d, onChange, error }: { k: (typeof DAYS)[number]; d: DayHours; onChange: (d: DayHours) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderBottom: "1px solid #dfe3dc" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 0", fontSize: "15px" }}>
        <b style={{ width: "42px" }}>{DAY_WORD[k]}</b>
        <button type="button" aria-expanded={open} disabled={!d.on} onClick={() => setOpen(!open)} className={d.on ? "" : "muted"} style={{ flex: "1", textAlign: "left", background: "none", border: 0, font: "inherit", color: "inherit", padding: 0, cursor: d.on ? "pointer" : "default" }} title={d.on ? `Change ${DAY_WORD[k]} hours` : undefined}>
          <FlashOnChange value={summary(d)}>{summary(d)}</FlashOnChange>
        </button>
        <Switch on={d.on} label={`Works on ${DAY_WORD[k]}`} onChange={(on) => (onChange({ ...d, on }), on || setOpen(false))} />
      </div>
      {open && d.on && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, paddingBottom: 12 }}>
          {(
            [
              ["start", "From"],
              ["end", "To"],
              ["breakStart", "Break from"],
              ["breakEnd", "Break to"]
            ] as const
          ).map(([f, label]) => (
            <label key={f} className="lbl" style={{ fontSize: 13 }}>
              {label}
              <Inp type="time" step={900} value={d[f]} invalid={!!error} onChange={(e) => onChange({ ...d, [f]: e.target.value })} style={{ height: 44 }} />
            </label>
          ))}
          {error && (
            <p className="field-error" role="alert" style={{ gridColumn: "1 / -1" }}>
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function dayError(d: DayHours) {
  if (!d.on) return "";
  if (toMin(d.end) <= toMin(d.start)) return "The day must end after it starts.";
  if ((d.breakStart && !d.breakEnd) || (!d.breakStart && d.breakEnd)) return "Give the break a start and an end, or clear both.";
  if (d.breakStart && (toMin(d.breakStart) < toMin(d.start) || toMin(d.breakEnd) > toMin(d.end) || toMin(d.breakEnd) <= toMin(d.breakStart))) return "Keep the break inside the working hours.";
  return "";
}

export function StaffHours() {
  const salon = useLocal(salonStore);
  const params = useSearchParams();
  const who = params.get("who") ?? "";
  const saved = salon.people.find((p) => p.id === who) ?? salon.people[salon.people.length - 1];
  if (who === "new" || !saved) return <AddPerson />;
  return <PersonHours salon={salon} saved={saved} />;
}

/** A new person at the salon: a name and what they do; their hours come next. */
function AddPerson() {
  const { world } = useSnapshot();
  const router = useRouter();
  const [name, setName] = useState("");
  const [role, setRole] = useState("Stylist");
  const [error, setError] = useState("");
  const add = () => {
    if (name.trim().length < 2) return setError("Write the person's name");
    const id = `p${Date.now().toString(36)}`;
    salonStore.set((s) => ({ ...s, people: [...s.people, newPerson(id, name.trim(), role.trim() || "Stylist")] }));
    toast(`${name.trim()} added, now set their hours`, { tone: "ok" });
    router.replace(`/console/staff/hours?who=${id}`);
  };
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back to bookings" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/bookings" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          Add a person
        </h1>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Someone who takes bookings at {world.shops[SALON_SHOP]?.name ?? "your salon"}
      </p>
      <div data-form style={{ display: "grid", gap: "12px", marginTop: "14px", maxWidth: 420 }}>
        <label className="lbl">
          Name
          <Inp value={name} onChange={(e) => (setName(e.target.value), setError(""))} invalid={!!error} autoFocus onKeyDown={(e) => e.key === "Enter" && add()} />
        </label>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <label className="lbl">
          What they do
          <Inp value={role} onChange={(e) => setRole(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        </label>
        <button type="button" className="btn ink" data-submit onClick={add}>
          Add person
        </button>
      </div>
    </>
  );
}

function PersonHours({ salon, saved }: { salon: Salon; saved: Person }) {
  const { world } = useSnapshot();
  const router = useRouter();
  const [draft, setDraft] = useState<Person | null>(null);
  const [adding, setAdding] = useState<TimeOff | null>(null);
  const [offError, setOffError] = useState("");
  const [slotPick, setSlotPick] = useState(false);
  const [tried, setTried] = useState(false);
  const p = draft && draft.id === saved.id ? draft : saved;
  const edit = (next: Person) => setDraft(next);
  const errors = Object.fromEntries(DAYS.map((k) => [k, dayError(p.week[k])])) as Record<string, string>;
  const affected = (o: TimeOff) => bookings(world).filter((b) => staffFor(b, salon) === p.id && b.status !== "DELIVERED" && new Date((b.slot ?? b.createdAt) + 19_800_000).toISOString().slice(0, 10) >= o.from && new Date((b.slot ?? b.createdAt) + 19_800_000).toISOString().slice(0, 10) <= o.to).length;
  const fmtDay = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`));

  const save = () => {
    setTried(true);
    const bad = DAYS.find((k) => errors[k]);
    if (bad) {
      toast(`${DAY_WORD[bad]}: ${errors[bad]}`, { tone: "bad" });
      return;
    }
    salonStore.set((s) => ({ ...s, people: s.people.map((x) => (x.id === p.id ? p : x)) }));
    setDraft(null);
    toast(`${p.name}'s hours saved. The booking calendar uses them now.`, { tone: "ok" });
    router.push("/console/staff", { transitionTypes: ["nav-back"] });
  };

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back to staff" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/staff" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          {p.name}&apos;s hours
        </h1>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        {p.role} at {world.shops[SALON_SHOP]?.name ?? "Glow Salon"}
      </p>
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Every week</p>
      {DAYS.map((k) => (
        <DayRow key={`${p.id}-${k}`} k={k} d={p.week[k]} error={tried || p.week[k] !== saved.week[k] ? errors[k] : ""} onChange={(d) => edit({ ...p, week: { ...p.week, [k]: d } })} />
      ))}
      <p style={{ fontWeight: "600", marginTop: "16px" }}>Time off</p>
      <div style={{ marginTop: "6px" }}>
        {p.off.map((o, i) => {
          const n = affected(o);
          return (
            <div key={`${o.from}-${i}`} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
              <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                {o.from === o.to ? fmtDay(o.from) : `${fmtDay(o.from).split(" ")[0]} ${fmtDay(o.from).split(" ")[1] === fmtDay(o.to).split(" ")[1] ? "" : fmtDay(o.from).split(" ")[1] + " "}to ${fmtDay(o.to)}`}
                <br />
                <span className="muted" style={{ fontSize: "14px" }}>
                  {o.why}
                </span>
              </span>
              <span className={n ? "chip wait" : "chip ok"}>{n ? `${n} ${n === 1 ? "booking" : "bookings"} to move` : "No bookings to move"}</span>
              <Act aria-label={`Remove time off from ${o.from}`} onClick={() => edit({ ...p, off: p.off.filter((_, j) => j !== i) })} style={{ fontSize: 14 }}>
                Remove
              </Act>
            </div>
          );
        })}
        {adding ? (
          <div data-form style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "8px 0" }}>
            <label className="lbl" style={{ fontSize: 13 }}>
              From
              <Inp type="date" value={adding.from} onChange={(e) => setAdding({ ...adding, from: e.target.value })} style={{ height: 44 }} invalid={!!offError} />
            </label>
            <label className="lbl" style={{ fontSize: 13 }}>
              To
              <Inp type="date" value={adding.to} onChange={(e) => setAdding({ ...adding, to: e.target.value })} style={{ height: 44 }} invalid={!!offError} />
            </label>
            <label className="lbl" style={{ fontSize: 13, gridColumn: "1 / -1" }}>
              Reason (only your team sees it)
              <Inp value={adding.why} onChange={(e) => setAdding({ ...adding, why: e.target.value })} style={{ height: 44 }} />
            </label>
            {offError && (
              <p className="field-error" role="alert" style={{ gridColumn: "1 / -1" }}>
                {offError}
              </p>
            )}
            <button
              type="button"
              className="btn ink sm"
              data-submit
              onClick={() => {
                if (!adding.from || !adding.to || adding.to < adding.from) return setOffError("Choose a start date and an end date on or after it.");
                edit({ ...p, off: [...p.off, { ...adding, why: adding.why.trim() || "Time off" }].sort((a, b) => a.from.localeCompare(b.from)) });
                setAdding(null);
                setOffError("");
              }}
            >
              Add time off
            </button>
            <button type="button" className="btn out sm" onClick={() => (setAdding(null), setOffError(""))}>
              Cancel
            </button>
          </div>
        ) : (
          <Act onClick={() => setAdding({ from: "", to: "", why: "" })} style={{ fontWeight: 600, display: "inline-block", padding: "6px 0" }}>
            Add time off
          </Act>
        )}
      </div>
      <label className="lbl" style={{ marginTop: "12px" }}>
        Booking slots every
        <span className="inp" style={{ height: "48px", gap: "8px" }}>
          {slotPick ? (
            <select autoFocus value={p.slot} onChange={(e) => (edit({ ...p, slot: Number(e.target.value) }), setSlotPick(false))} onBlur={() => setSlotPick(false)} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
              {[10, 15, 20, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          ) : (
            <>
              <span style={{ flex: "1" }}>{p.slot} minutes</span>
              <Act onClick={() => setSlotPick(true)} style={{ fontWeight: "600" }}>
                Change
              </Act>
            </>
          )}
        </span>
      </label>
      {draft && draft.id === saved.id && (
        <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>
          Changes are not saved yet.
        </p>
      )}
      <SaveHours onSave={save} />
    </>
  );
}

function SaveHours({ onSave }: { onSave: () => void }) {
  useKeys({ "mod+s": onSave });
  return (
    <div className="phone-dock" style={{ margin: "16px -16px 0" }}>
      <button type="button" className="btn ink lg" style={{ width: "100%" }} onClick={onSave} title="Save hours (Ctrl+S)">
        Save hours
      </button>
    </div>
  );
}

// ---------- B54 my bookings (staff) ----------

export function MyBookings() {
  const { world, ready } = useSnapshot();
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const step = useBookingStep();
  const reduce = useReducedMotion();
  const { account } = useAccount();
  // A real salon finds the signed-in person among its people by first name; the demo is Divya.
  const first = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const me = syncMode() === "remote" ? salon.people.find((p) => !!account && first(p.name) === first(account.name)) : (salon.people.find((p) => p.id === "divya") ?? salon.people[0]);
  const midnight = now ? istMidnight(now) : 0;
  const mine = bookings(world)
    .filter((o) => midnight && me && (o.slot ?? o.createdAt) >= midnight && (o.slot ?? o.createdAt) < midnight + 86_400_000 && staffFor(o, salon) === me.id)
    .sort((a, b) => (a.slot ?? a.createdAt) - (b.slot ?? b.createdAt));
  const nextId = mine.find((o) => o.status === "ACCEPTED" || o.status === "NEW")?.id;
  const inChair = mine.find((o) => o.status === "PREPARING");
  useKeys({
    d: () => inChair && step(inChair, "DELIVERED"),
    s: () => {
      const o = mine.find((x) => x.id === nextId);
      if (o) step(o, "PREPARING");
    }
  });
  if (!me) {
    return (
      <>
        <h1 className="d" style={{ fontSize: "30px" }}>
          Your bookings
        </h1>
        <p className="card" style={{ padding: "12px 16px", marginTop: 10 }}>
          Your bookings show here once the owner adds you to the salon&apos;s people with the name {account?.name ?? "you signed in with"}
        </p>
      </>
    );
  }
  return (
    <>
      <p className="muted" style={{ fontSize: "14px" }}>
        {world.shops[SALON_SHOP]?.name ?? "Glow Salon"}, signed in as {me.name}
      </p>
      <h1 className="d" style={{ fontSize: "30px" }}>
        Today, {mine.length} {mine.length === 1 ? "booking" : "bookings"}
      </h1>
      {!ready ? (
        <Connecting />
      ) : (
        <AnimatePresence initial={false}>
          {mine.map((o) => {
            const st = o.status === "DELIVERED" ? { cls: "chip ok", w: "Done" } : o.status === "PREPARING" ? { cls: "chip new", w: "In chair" } : o.id === nextId ? { cls: "chip", w: "Next" } : { cls: "chip", w: "Later" };
            const live = o.status === "PREPARING" || o.id === nextId;
            const note = salon.notes[o.id] ?? o.note;
            return (
              <motion.div key={o.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING} className={live ? "slip" : "card"} style={{ padding: live ? "12px 14px" : "13px 15px", marginTop: "10px" }}>
                <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span className="num" style={{ fontSize: "22px" }}>
                    {time(o.slot ?? o.createdAt)}
                  </span>
                  <FlashOnChange value={st.w} className={st.cls}>
                    {st.w}
                  </FlashOnChange>
                </p>
                <p style={{ fontWeight: "600" }}>{o.customer}</p>
                <p className="muted" style={{ fontSize: "14px" }}>
                  {serviceName(o)}, {serviceMinutes(world, o)} min{note ? `. Note: ${note}` : ""}
                </p>
                {o.status === "PREPARING" && (
                  <button type="button" className="btn signal sm" style={{ width: "100%", marginTop: "10px" }} title="Done (D)" onClick={() => step(o, "DELIVERED")}>
                    Done
                  </button>
                )}
                {o.id === nextId && (
                  <button type="button" className="btn out sm" style={{ width: "100%", marginTop: "10px" }} title="Start (S)" onClick={() => step(o, "PREPARING")}>
                    Start
                  </button>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      )}
      {ready && !mine.length && (
        <p className="card" style={{ padding: "12px 16px", marginTop: 10 }}>
          No bookings with you today yet. New ones appear here as customers book.
        </p>
      )}
      <p className="muted" style={{ fontSize: "13px", marginTop: "12px" }}>
        You see only your own bookings. Prices and payments stay with the front desk.
      </p>
    </>
  );
}

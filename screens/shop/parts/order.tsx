"use client";

import Link, { useRouter } from "@/ui/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Flash, useClient, useNow, useSyncEvents } from "@/features/sync/react";
import { date, inr, phone as fmtPhone, time } from "@/features/sync/format";
import { billKind, gstRateOf, isService, type Order, type OrderStatus, type Shop } from "@/features/sync/model";
import { Icon, Inp, Sheet, SheetScreen, toast } from "@/ui/vm";
import { dayMonth, invoiceNo, isActive, linesText, longDate, readyAt, statusChip, stepsFor, stepWord } from "./data";
import { cancelByCustomer, useOrder } from "./hooks";
import { Choices, LiveBadge, Skeleton } from "./kit";
import { DockPortal } from "./checkout";
import { ShopBoard } from "./shop-page";
import { setCheckout, setProfile, startCart, ticketId, useShopState } from "./store";
import { deviceClient, syncMode } from "@/features/sync/runtime";

const back = { width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: -10, color: "inherit" } as const;
const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };

function Loading() {
  return (
    <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
      <Skeleton h={30} w={200} />
      <Skeleton h={140} />
      <Skeleton h={160} />
    </div>
  );
}

/** A just-placed order the shop refused (an item sold out on the way, the shop closed). */
function Refused() {
  const router = useRouter();
  const { checkout } = useShopState();
  return (
    <div style={{ marginTop: 24 }}>
      <img src="/clay/cross_mark.png" alt="" width={72} height={72} style={{ display: "block", width: 72, height: 72 }} />
      <h1 className="d" style={{ fontSize: 32, marginTop: 14 }}>
        The shop couldn&apos;t take this order
      </h1>
      <p style={{ fontSize: 16, marginTop: 8 }}>Something changed while it was on its way, like an item selling out. Nothing was charged. Your items are ready to try again.</p>
      <button
        type="button"
        className="btn signal lg"
        style={{ width: "100%", marginTop: 18 }}
        onClick={() => {
          const last = checkout.last;
          if (last) startCart(last.shopId, last.lines);
          setCheckout({ last: null });
          router.push("/cart", { transitionTypes: ["nav-forward"] });
        }}
      >
        Back to my cart
      </button>
    </div>
  );
}

function payLine(shop: Shop, order: Order) {
  const where = shop.kind === "clinic" ? "at the clinic" : shop.kind === "salon" ? "at the salon" : "at the counter";
  if (order.pay === "COMPLETED") return order.method === "UPI" ? `${inr(order.total)} paid by UPI` : order.method === "ONLINE" ? `${inr(order.total)} paid online` : `${inr(order.total)} paid in cash`;
  if (order.pay === "REFUNDED") return `${inr(order.total)} refunded to your UPI account`;
  if (order.status !== "CANCELLED" && order.claim?.open) return `You paid ${inr(order.total)} by UPI. ${shop.name} confirms when it shows in their UPI app`;
  if (order.status !== "CANCELLED" && order.claim) return `${shop.name} hasn't received ${inr(order.total)} yet. Check your UPI app, or pay at the counter`;
  return `Pay ${inr(order.total)} ${where}`;
}

// ---------- C11 Placed: the one celebratory moment ----------

type InstallEvent = Event & { prompt: () => Promise<void> };

export function Placed({ orderKey: key }: { orderKey: string }) {
  const { ready, order, shop, refused } = useOrder(key);
  const reduce = useReducedMotion();
  const install = useRef<InstallEvent | null>(null);
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault();
      install.current = e as InstallEvent;
    };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  if (refused) return <Refused />;
  if (!ready || !order || !shop) return <Loading />;
  const accepted = order.status !== "NEW";
  return (
    <>
      <motion.img
        src="/clay/party_popper.png"
        alt=""
        width={84}
        height={84}
        style={{ display: "block", width: 84, height: 84, marginTop: -12 }}
        initial={reduce ? false : { scale: 0.3, rotate: -40, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 33, delay: 0.1 }}
      />
      <h1 className="d" style={{ fontSize: 40, marginTop: 14 }}>
        Order sent
      </h1>
      <p style={{ fontSize: 17, marginTop: 8 }}>{shop.name} has your order. Show this token at the counter.</p>
      <div className="slip" style={{ marginTop: 24, padding: "18px 20px" }}>
        <p className="muted" style={{ fontSize: 14, fontWeight: 600 }}>
          Your token
        </p>
        <motion.p className="num" style={{ fontSize: 96, lineHeight: 0.9, marginTop: 4, transformOrigin: "left bottom" }} initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRING, delay: 0.25 }}>
          {order.token}
        </motion.p>
        <div style={{ display: "grid", gap: 10, marginTop: 16, fontSize: 15 }} aria-live="polite">
          <Flash id={order.id}>
            <p style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {order.status === "CANCELLED" ? (
                <Icon name="close" size={18} style={{ color: "#c21f1f" }} />
              ) : accepted ? (
                <Icon name="check" size={18} className="shop-tick leaf" />
              ) : (
                <span className="live" style={{ background: "#8a5a00", boxShadow: "0 0 0 4px rgba(138,90,0,.15)" }} />
              )}
              {order.status === "CANCELLED" ? "Cancelled" : accepted ? stepWord(shop.kind, order.status, order.type) : "Waiting for the shop to accept"}
            </p>
          </Flash>
          <p style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {order.pay === "COMPLETED" ? <Icon name="check" size={18} className="leaf" /> : <Icon name="money" size={18} />}
            {payLine(shop, order)}
          </p>
          <p style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Icon name="clock" size={18} />
            {order.slot ? `Ready at ${time(order.slot)}` : `Ready about ${readyAt(shop, order)}`}
          </p>
        </div>
      </div>
      <div className="panel" style={{ marginTop: 18, padding: "14px 16px", display: "flex", gap: 12, alignItems: "center" }}>
        <img src="/brand/mark-on-light.webp" alt="" style={{ width: 36, height: 36 }} />
        <p style={{ flex: 1, fontSize: 14 }}>Add {shop.name} to your home screen to order in one tap next time.</p>
        <button
          className="btn out sm"
          type="button"
          onClick={async () => {
            if (install.current) {
              await install.current.prompt();
              install.current = null;
            } else toast("Open your browser's menu and choose Add to Home screen", { tone: "info", ms: 4500 });
          }}
        >
          Add
        </button>
      </div>
      <DockPortal>
        <Link className="btn signal lg" href={`/o/${key}`} transitionTypes={["nav-forward"]}>
          Track your order
        </Link>
        <Link className="btn ghost" href="/shops" transitionTypes={["nav-back"]}>
          Back to shops
        </Link>
      </DockPortal>
    </>
  );
}

// ---------- C12 Track ----------

/** Toasts the shop's moves on this order as they arrive from the counter. */
export function useOrderToasts(order: Order | null, shop: Shop | null) {
  useSyncEvents(
    (event, own) => {
      if (own || !order || !shop) return;
      if (!event.changes.some((c) => c.table === "orders" && c.id === order.id)) return;
      if (event.kind === "payment.received") toast(`${shop.name} confirmed your payment`, { tone: "ok" });
      else if (event.kind.startsWith("order.")) {
        const status = event.kind.slice(6).toUpperCase() as OrderStatus;
        if (status === "CANCELLED") toast(`${shop.name} cancelled order #${order.token}`, { tone: "bad" });
        else if (stepWord(shop.kind, status, order.type)) toast(`${shop.name}: ${stepWord(shop.kind, status, order.type)}`, { tone: "ok" });
      }
    },
    [order?.id, shop?.id]
  );
}

function headline(shop: Shop, order: Order) {
  const at = `${shop.name}, ${shop.area}`;
  switch (order.status) {
    case "NEW":
      return { big: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept", text: `${shop.name} usually answers within a few minutes.` };
    case "ACCEPTED":
    case "PREPARING":
      return { big: stepWord(shop.kind, order.status, order.type), text: order.type === "DELIVERY" ? `Ready about ${readyAt(shop, order)}, then on its way to you.` : `Ready about ${order.slot ? time(order.slot) : readyAt(shop, order)}. Show token ${order.token} at the counter of ${at}.` };
    case "READY":
      return { big: stepWord(shop.kind, "READY", order.type), text: order.type === "DELIVERY" ? `${shop.name} has sent it. Keep your phone near you.` : `Show token ${order.token} at the counter of ${at}.` };
    case "DELIVERED":
      return { big: stepWord(shop.kind, "DELIVERED", order.type), text: `Thank you for ordering from ${shop.name}.` };
    default:
      return { big: "Cancelled", text: `${order.cancelReason || "This order was cancelled."}${order.pay === "REFUNDED" ? " Your UPI payment goes back to the same account." : ""}` };
  }
}

export function Track({ orderKey: key }: { orderKey: string }) {
  const { ready, order, shop, refused } = useOrder(key);
  const reduce = useReducedMotion();
  useOrderToasts(order, shop);
  if (refused) return <Refused />;
  if (!ready || !order || !shop) return <Loading />;
  const h = headline(shop, order);
  const cancelled = order.status === "CANCELLED";
  const flow = stepsFor(shop.kind);
  const reached = new Map(order.steps.map((s) => [s.status, s.at]));
  const currentIndex = cancelled ? -1 : flow.indexOf(order.status);
  const rows: { status: OrderStatus; at: number | null; state: "done" | "now" | "next" | "bad" }[] = cancelled
    ? [...order.steps.map((s) => ({ status: s.status, at: s.at, state: (s.status === "CANCELLED" ? "bad" : "done") as "done" | "bad" }))]
    : flow.map((s, i) => ({ status: s, at: reached.get(s) ?? null, state: i < currentIndex ? "done" : i === currentIndex ? "now" : "next" }));
  const chip =
    order.pay === "COMPLETED"
      ? { tone: "ok", text: "Confirmed by shop" }
      : order.pay === "REFUNDED"
        ? { tone: "new", text: "Refunded" }
        : cancelled
          ? { tone: "", text: "Not paid" }
          : order.claim?.open
            ? { tone: "wait", text: "Shop is checking" }
            : order.claim
              ? { tone: "bad", text: "Not received yet" }
              : { tone: "wait", text: "Pay at the counter" };
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back to your orders" style={back} href="/me/orders" transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          {isService(shop.kind) ? "Booking" : "Order"} #{order.token}
        </p>
        <LiveBadge />
      </div>
      <div className="night" style={{ borderRadius: 18, padding: "18px 20px", marginTop: 12, overflow: "hidden" }} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={order.status} initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
            <p className="d" style={{ fontSize: 34, color: cancelled ? "#ff8a8a" : "#1ec926" }}>
              {h.big}
            </p>
            <p style={{ fontSize: 15, marginTop: 6 }}>{h.text}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <ol style={{ listStyle: "none", padding: 0, margin: "20px 0 0", display: "grid" }} aria-label="Order steps">
        {rows.map((r, i) => (
          <motion.li key={r.status} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={SPRING} style={{ display: "flex", gap: 14, paddingBottom: i === rows.length - 1 ? 0 : 14, color: r.state === "next" ? "#5b6259" : undefined }}>
            {r.state === "done" ? (
              <span key={`${r.status}-done`} className="shop-tick" style={{ width: 24, height: 24, borderRadius: "50%", background: "#06702a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name="check" size={14} />
              </span>
            ) : r.state === "now" ? (
              <span className="shop-tick" style={{ width: 24, height: 24, borderRadius: "50%", background: "#1ec926", boxShadow: "0 0 0 5px rgba(30,201,38,.22)", flexShrink: 0 }} />
            ) : r.state === "bad" ? (
              <span className="shop-tick" style={{ width: 24, height: 24, borderRadius: "50%", background: "#c21f1f", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name="close" size={14} />
              </span>
            ) : (
              <span style={{ width: 24, height: 24, borderRadius: "50%", border: "2px solid #dfe3dc", flexShrink: 0 }} />
            )}
            <span style={{ flex: 1, fontWeight: r.state === "now" || r.state === "bad" ? 700 : 400 }}>{stepWord(shop.kind, r.status, order.type)}</span>
            {r.at && (
              <span className={`num${r.state === "now" ? "" : " muted"}`} style={{ fontSize: 16 }}>
                {time(r.at)}
              </span>
            )}
          </motion.li>
        ))}
      </ol>
      {order.noShow && <NoShowNotice order={order} shop={shop} />}
      <div className="card" style={{ marginTop: 20, padding: "14px 16px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 600 }}>Payment</span>
          <Flash id={order.id}>
            <span className={`chip ${chip.tone}`}>{chip.text}</span>
          </Flash>
        </p>
        <p style={{ fontSize: 14, marginTop: 8 }} className="muted">
          {linesText(order.lines, 4)}
        </p>
        <p style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
          <span>{order.pay === "COMPLETED" ? (order.method === "UPI" ? "Paid by UPI" : order.method === "ONLINE" ? "Paid online" : "Paid in cash") : order.pay === "REFUNDED" ? (order.method === "ONLINE" ? "Refunded" : "Refunded by UPI") : cancelled ? "Nothing to pay" : order.claim?.open ? "Paid by UPI, shop is checking" : order.claim ? "Shop hasn't received it yet" : "Pay at the counter"}</span>
          <span className="num" style={{ fontSize: 18 }}>
            {inr(order.total)}
          </span>
        </p>
        {order.pay === "PENDING" && !cancelled && order.claim && (
          <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
            {order.claim.open
              ? `${shop.name} sees your message${order.claim.ref ? ` with UPI reference ending ${order.claim.ref.slice(-4)}` : ""} and taps Received when the money shows`
              : "If money left your account, open your UPI app's payment details and send the 12-digit UPI reference"}
          </p>
        )}
        {order.pay === "PENDING" && !cancelled && !order.claim?.open && (
          <Link href={order.claim ? `/checkout/waiting?order=${key}` : `/checkout/pay?order=${key}`} transitionTypes={["nav-forward"]} style={{ display: "inline-block", marginTop: 8, fontWeight: 600, fontSize: 15 }}>
            {order.claim ? "I paid, send the UPI reference" : "Pay now by UPI"}
          </Link>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
        <a className="btn out" href={`tel:+91${shop.phone}`}>
          <Icon name="phone" size={18} />
          Call shop
        </a>
        <Link className="btn out" href={`/o/${key}/receipt`} transitionTypes={["nav-forward"]}>
          <Icon name="doc" size={18} />
          Receipt
        </Link>
      </div>
      <div style={{ display: "grid", gap: 12, justifyItems: "center", marginTop: 18, fontSize: 15, fontWeight: 600 }}>
        {/* The time only matters for bookings */}
        {canCancel(order, false, 0) && (
          <Link href={`/o/${key}/cancel`} transitionTypes={["nav-forward"]} style={{ color: "#c21f1f" }}>
            Cancel order
          </Link>
        )}
        {order.status === "DELIVERED" && shop.kind !== "clinic" && (
          <Link href={`/o/${key}/rate`} transitionTypes={["nav-forward"]}>
            Rate your order
          </Link>
        )}
        <Link href={`/o/${key}/report`} transitionTypes={["nav-forward"]}>
          Report a problem with this order
        </Link>
      </div>
    </>
  );
}

// ---------- C13 Booking ----------

function icsFile(shop: Shop, order: Order, minutes: number) {
  const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = order.slot ?? order.createdAt;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VyapaarMate//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${order.id}@vyapaarmate`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + minutes * 60_000)}`,
    `SUMMARY:${order.lines.map((l) => l.name).join(", ")} at ${shop.name}`,
    `LOCATION:${shop.address.replace(/,/g, "\\,")}`,
    `DESCRIPTION:Booking #${order.token}. Call ${fmtPhone(shop.phone)} to change it.`,
    "END:VEVENT",
    "END:VCALENDAR"
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${shop.slug}-booking-${order.token}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Orders can be cancelled until the shop accepts them; after that the food is being made, so the
 * customer calls the shop. Bookings until two hours before (or while the shop hasn't confirmed);
 * an unpaid booking stays cancellable later (better than not coming) and is marked late.
 */
export function canCancel(order: Order, service: boolean, now: number) {
  if (!isActive(order)) return false;
  if (!lateCancel(order, service, now)) return true;
  return service && order.pay === "PENDING";
}

/** Cancelling now is late: the shop has accepted (or a booking is under two hours away). */
export function lateCancel(order: Order, service: boolean, now: number) {
  if (order.status === "NEW") return false;
  return !(service && order.status === "ACCEPTED" && !!order.slot && order.slot - now > 2 * 3_600_000);
}

async function customerCancel(order: Order, reason: string, service: boolean, now: number) {
  if (!canCancel(order, service, now)) return { ok: false as const, error: "It's too late to cancel here. Call the shop." };
  return cancelByCustomer(order, reason, service);
}

export function Booking({ bookingKey: key }: { bookingKey: string }) {
  const router = useRouter();
  const { ready, order, shop, refused, world } = useOrder(key);
  const now = useNow(30_000);
  const [asking, setAsking] = useState(false);
  useOrderToasts(order, shop);
  if (refused) return <Refused />;
  if (!ready || !order || !shop) return <Loading />;
  const where = shop.kind === "clinic" ? "clinic" : "salon";
  const minutes = Math.max(15, order.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 15) * l.qty, 0));
  const chip = order.status === "NEW" ? { tone: "wait", text: `Waiting for the ${where}` } : order.status === "ACCEPTED" ? { tone: "ok", text: `Confirmed by ${where}` } : statusChip(shop, order);
  const cancellable = canCancel(order, true, now);
  const until = order.slot ? order.slot - 2 * 3_600_000 : null;
  const row = { display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0" } as const;
  const doCancel = async () => {
    const r = await customerCancel(order, "booking cancelled", true, now);
    setAsking(false);
    if (r.ok) {
      toast(`Booking #${order.token} cancelled`, { tone: "ok" });
      router.push("/me/bookings", { transitionTypes: ["nav-back"] });
    } else toast(r.error, { tone: "bad" });
  };
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back to your bookings" style={back} href="/me/bookings" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Booking
        </p>
        <LiveBadge />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, gap: 10 }}>
        <ShopBoard shop={shop} size={15} />
        <Flash id={order.id}>
          <span className={`chip ${chip.tone}`}>{chip.text}</span>
        </Flash>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 18 }}>
        <div style={{ flex: 1 }}>
          {order.slot ? (
            <>
              <p className="num" style={{ fontSize: 44, lineHeight: 1 }}>
                {time(order.slot)}
              </p>
              <p className="d" style={{ fontSize: 22, marginTop: 4 }}>
                {longDate(order.slot)}
              </p>
            </>
          ) : (
            <>
              <p className="num" style={{ fontSize: 44, lineHeight: 1 }}>
                Token {order.token}
              </p>
              <p className="d" style={{ fontSize: 22, marginTop: 4 }}>
                Today&apos;s queue
              </p>
            </>
          )}
        </div>
        <img src="/clay/spiral_calendar.png" alt="" width={68} height={68} style={{ display: "block", width: 68, height: 68 }} />
      </div>
      <div style={{ marginTop: 14, fontSize: 15 }}>
        <p style={row}>
          <span className="muted">{shop.kind === "clinic" ? "Consultation" : "Service"}</span>
          <span style={{ textAlign: "right" }}>{order.lines.map((l) => l.name).join(", ")}</span>
        </p>
        <p style={row}>
          <span className="muted">Time</span>
          <span style={{ textAlign: "right" }}>{minutes} min</span>
        </p>
        <p style={row}>
          <span className="muted">{shop.kind === "clinic" ? "Doctor" : "Token"}</span>
          <span style={{ textAlign: "right" }}>{shop.kind === "clinic" ? shop.owner : `#${order.token}`}</span>
        </p>
        <p style={row}>
          <span className="muted">Pay</span>
          <span style={{ textAlign: "right" }}>
            <b className="num" style={{ fontSize: 17 }}>
              {inr(order.total)}
            </b>{" "}
            {order.pay === "COMPLETED" ? "paid by UPI" : order.pay === "REFUNDED" ? "refunded" : `at the ${where}`}
          </span>
        </p>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0" }}>
        <span style={{ flex: 1, fontSize: 16, lineHeight: 1.35 }}>
          <Icon name="pin" size={18} /> {shop.address}
        </span>
        <a style={{ fontWeight: 600 }} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`} target="_blank" rel="noreferrer">
          Map
        </a>
      </div>
      {order.status === "CANCELLED" ? (
        <div className="panel" style={{ padding: "14px 16px", marginTop: 10, fontSize: 14, lineHeight: 1.5, background: "#fde7e7", color: "#c21f1f" }}>
          {order.cancelReason || "This booking was cancelled."}
        </div>
      ) : (
        <div className="panel" style={{ padding: "14px 16px", marginTop: 10, fontSize: 14, lineHeight: 1.5 }}>
          {until ? `Free to change or cancel until ${time(until)} on ${dayMonth(until)}. After that, call the ${where}.` : `To leave the queue, use the queue page or call the ${where}.`}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
        <button className="btn out sm" style={{ width: "100%" }} type="button" onClick={() => (icsFile(shop, order, minutes), toast("Calendar file downloaded", { tone: "ok" }))}>
          <Icon name="calendar" size={18} />
          Add to calendar
        </button>
        <a className="btn out sm" style={{ width: "100%" }} href={`tel:+91${shop.phone}`}>
          <Icon name="phone" size={18} />
          Call {where}
        </a>
      </div>
      <p style={{ display: "flex", gap: 16, justifyContent: "center", marginTop: 16, fontSize: 15, fontWeight: 600 }}>
        {!order.slot && order.status !== "CANCELLED" && (
          <Link href={`/s/${shop.slug}/queue`} transitionTypes={["nav-forward"]}>
            My place in the queue
          </Link>
        )}
        <Link href={`/booking/${key}/receipt`} transitionTypes={["nav-forward"]}>
          Receipt
        </Link>
        {order.pay === "PENDING" && order.status !== "CANCELLED" && (
          <Link href={`/checkout/pay?order=${key}`} transitionTypes={["nav-forward"]}>
            Pay now by UPI
          </Link>
        )}
      </p>
      {isActive(order) && (
        <DockPortal>
          {order.slot && cancellable ? (
            <Link className="btn ink lg" style={{ width: "100%" }} href={`/s/${shop.slug}/book?reschedule=${key}`} transitionTypes={["nav-forward"]}>
              Reschedule
            </Link>
          ) : null}
          {cancellable ? (
            <button type="button" className="btn ghost sm" style={{ width: "100%", color: "#c21f1f" }} onClick={() => setAsking(true)}>
              Cancel booking
            </button>
          ) : (
            <a className="btn out lg" style={{ width: "100%" }} href={`tel:+91${shop.phone}`}>
              Call to change it
            </a>
          )}
        </DockPortal>
      )}
      <Sheet open={asking} onClose={() => setAsking(false)} label="Cancel this booking?">
        <p className="d" style={{ fontSize: 26 }}>
          Cancel booking #{order.token}?
        </p>
        <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>
          {shop.name} frees the time for someone else.{order.pay === "COMPLETED" ? ` Your ${inr(order.total)} goes back to the same UPI account.` : ""}
        </p>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button type="button" className="btn danger lg" onClick={doCancel}>
            Cancel booking
          </button>
          <button type="button" className="btn out lg" data-autofocus onClick={() => setAsking(false)}>
            Keep my booking
          </button>
        </div>
      </Sheet>
    </>
  );
}

// ---------- C14 Receipts ----------

function printReceipt() {
  window.print();
}

export function Receipt({ orderKey: key }: { orderKey: string }) {
  const { ready, order, shop, world } = useOrder(key);
  if (!ready || !order || !shop) return <Loading />;
  if (shop.kind === "clinic") return <ClinicReceipt order={order} shop={shop} backHref={`/o/${key}`} />;
  const payment = Object.values(world.payments).find((p) => p.orderId === order.id);
  const taxable = order.subtotal - order.discount;
  const half = Math.round(order.gst / 2);
  const tax = order.gst > 0;
  const sac = tax && (shop.kind === "tiffin" || shop.kind === "kitchen") ? " (SAC 996331)" : "";
  const kind = billKind(shop, order);
  const issued = order.steps.find((s) => s.status === "DELIVERED")?.at ?? order.updatedAt;
  const td = { textAlign: "right" } as const;
  return (
    <>
      <div className="shop-noprint" style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back to the order" style={back} href={`/o/${key}`} transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Receipt
        </p>
        <button className="btn out sm" type="button" onClick={printReceipt} title="Print or save as PDF">
          Download PDF
        </button>
      </div>
      <div className="shop-print" style={{ background: "#fff", borderRadius: 14, padding: 18, marginTop: 12, fontSize: 13, lineHeight: 1.45 }}>
        <p className="d" style={{ fontSize: 20, textAlign: "center" }}>
          {kind}
        </p>
        <p style={{ textAlign: "center", marginTop: 6 }}>
          <b>{shop.name}</b> {shop.legalName.startsWith(shop.name) ? shop.legalName.slice(shop.name.length).trim() : `(${shop.legalName})`}
          <br />
          {shop.address}
          <br />
          {[shop.gstin && `GSTIN ${shop.gstin}`, shop.fssai && `FSSAI licence ${shop.fssai}`].filter(Boolean).join(", ")}
        </p>
        <hr style={{ border: 0, borderTop: "1px dashed #b9c0b5", margin: "12px 0" }} />
        <p style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>
            {kind === "Tax invoice" ? "Invoice" : "Bill"} no. {invoiceNo(order)}
          </span>
          <span>
            {date(issued)}, {time(issued)}
          </span>
        </p>
        <p>
          Customer: {order.customer}, {fmtPhone(order.phone)}. Place of supply: {shop.state}
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid #dfe3dc" }}>
              <th style={{ textAlign: "left", padding: "6px 0" }}>Item{sac}</th>
              <th style={td}>Qty</th>
              <th style={td}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l, i) => (
              <tr key={l.itemId} style={i === order.lines.length - 1 ? { borderBottom: "1px solid #dfe3dc" } : undefined}>
                <td style={{ padding: "6px 0" }}>{l.name}</td>
                <td style={td}>{l.qty}</td>
                <td style={td} className="num">
                  {inr(l.price * l.qty).replace(/^(₹[\d,]+)$/, "$1.00")}
                </td>
              </tr>
            ))}
            {order.discount > 0 && (
              <tr>
                <td style={{ padding: "4px 0" }}>Discount ({order.offerCode})</td>
                <td />
                <td style={td} className="num">
                  {inr(-order.discount)}
                </td>
              </tr>
            )}
            {order.deliveryFee > 0 && (
              <tr>
                <td style={{ padding: "4px 0" }}>Delivery</td>
                <td />
                <td style={td} className="num">
                  {inr(order.deliveryFee)}
                </td>
              </tr>
            )}
            {tax && (
              <>
                <tr>
                  <td style={{ padding: "4px 0" }}>Taxable value</td>
                  <td />
                  <td style={td} className="num">
                    {inr(taxable)}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: "4px 0" }}>CGST {(order.gstBps ?? gstRateOf(shop)) / 200}%</td>
                  <td />
                  <td style={td} className="num">
                    {inr(half)}
                  </td>
                </tr>
                <tr style={{ borderBottom: "2px solid #000" }}>
                  <td style={{ padding: "4px 0" }}>SGST {(order.gstBps ?? gstRateOf(shop)) / 200}%</td>
                  <td />
                  <td style={td} className="num">
                    {inr(order.gst - half)}
                  </td>
                </tr>
              </>
            )}
            {(order.platformFee ?? 0) > 0 && (
              <tr>
                <td style={{ padding: "4px 0" }}>Handling fee, for VyapaarMate (not the shop&apos;s sale)</td>
                <td />
                <td style={td} className="num">
                  {inr(order.platformFee ?? 0)}
                </td>
              </tr>
            )}
            <tr style={tax ? undefined : { borderTop: "2px solid #000" }}>
              <td style={{ padding: "8px 0", fontWeight: 600, fontSize: 15 }}>Total</td>
              <td />
              <td style={{ textAlign: "right", fontSize: 18 }} className="num">
                {inr(order.total)}
              </td>
            </tr>
          </tbody>
        </table>
        <p style={{ marginTop: 6 }}>
          {order.pay === "COMPLETED" && payment
            ? payment.method === "ONLINE"
              ? `Paid online, confirmed automatically at ${time(payment.at)}. Ref ${payment.ref}.`
              : `Paid by ${payment.method === "UPI" ? `UPI to ${shop.upi}` : "cash at the counter"}, confirmed by the shop at ${time(payment.at)}.`
            : order.pay === "REFUNDED"
              ? `Cancelled. ${inr(order.total)} refunded to the ${order.method === "ONLINE" ? "account that paid" : "customer's UPI account"}.`
              : order.status === "CANCELLED"
                ? "Cancelled before payment. Nothing is due."
                : `Not paid yet. Pay ${inr(order.total)} at the counter.`}
        </p>
        <hr style={{ border: 0, borderTop: "1px dashed #b9c0b5", margin: "12px 0" }} />
        <p className="muted" style={{ textAlign: "center" }}>
          Issued by {shop.name} using VyapaarMate. Questions about this order: {fmtPhone(shop.phone)}.
        </p>
      </div>
    </>
  );
}

function ClinicReceipt({ order, shop, backHref }: { order: Order; shop: Shop; backHref: string }) {
  const row = { display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0" } as const;
  return (
    <>
      <div className="shop-noprint" style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href={backHref} transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Receipt
        </p>
        <button type="button" className="shop-plain shop-icon" aria-label="Download PDF" title="Print or save as PDF" onClick={printReceipt}>
          <Icon name="download" size={22} />
        </button>
      </div>
      <div className="slip shop-print" style={{ padding: 18, marginTop: 10, fontSize: 15 }}>
        <p className="d" style={{ fontSize: 24 }}>
          {shop.name}
        </p>
        <p className="muted" style={{ fontSize: 14 }}>
          {shop.address}
        </p>
        <hr className="rule" style={{ margin: "12px 0" }} />
        <div style={{ fontSize: 14 }}>
          <p style={row}>
            <span className="muted">Receipt</span>
            <span>{invoiceNo(order)}</span>
          </p>
          <p style={row}>
            <span className="muted">Date</span>
            <span>
              {date(order.slot ?? order.createdAt)}, {time(order.slot ?? order.createdAt)}
            </span>
          </p>
          <p style={row}>
            <span className="muted">Token</span>
            <b className="num" style={{ fontSize: 17 }}>
              {order.token}
            </b>
          </p>
          <p style={row}>
            <span className="muted">{shop.kind === "clinic" ? "Patient" : "Customer"}</span>
            <span>{order.customer}</span>
          </p>
        </div>
        <hr className="rule" style={{ margin: "10px 0" }} />
        <div style={{ fontSize: 14 }}>
          <p style={row}>
            <span className="muted">{shop.kind === "clinic" ? "Doctor" : "Salon"}</span>
            <span>{shop.kind === "clinic" ? shop.owner : shop.name}</span>
          </p>
          <p style={row}>
            <span className="muted">{shop.kind === "clinic" ? "Consultation" : "Service"}</span>
            <span style={{ textAlign: "right" }}>{order.lines.map((l) => l.name).join(", ")}</span>
          </p>
        </div>
        <hr className="rule" style={{ margin: "10px 0" }} />
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <b>Fee</b>
          <b className="num" style={{ fontSize: 26 }}>
            {inr(order.total)}
          </b>
        </p>
        {shop.kind === "clinic" && (
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            Healthcare service, exempt from GST.
          </p>
        )}
        <p style={{ fontSize: 13, marginTop: 8 }}>
          {order.pay === "COMPLETED"
            ? `Paid ${order.method === "UPI" ? `by UPI to ${shop.upi}` : order.method === "ONLINE" ? "online" : "in cash"}, confirmed ${order.method === "ONLINE" ? "automatically" : `by the ${shop.kind === "clinic" ? "clinic" : "salon"}`}.`
            : order.pay === "REFUNDED"
              ? order.method === "ONLINE" ? "Refunded to the account that paid." : "Refunded to the same UPI account."
              : order.status === "CANCELLED"
                ? "Cancelled. Nothing is due."
                : `Not paid yet. Pay at the ${shop.kind === "clinic" ? "desk" : "salon"}.`}
        </p>
      </div>
      {shop.kind === "clinic" && (
        <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
          This is a payment receipt, not a prescription. Prescriptions come from your doctor.
        </p>
      )}
    </>
  );
}

export function BookingReceipt({ bookingKey: key }: { bookingKey: string }) {
  const { ready, order, shop } = useOrder(key);
  if (!ready || !order || !shop) return <Loading />;
  return <ClinicReceipt order={order} shop={shop} backHref={`/booking/${key}`} />;
}

// ---------- C15 Cancel ----------

const cancelReasons = ["I ordered by mistake", "I want to change items", "It's taking too long", "Something else"] as const;

export function CancelSheet({ orderKey: key }: { orderKey: string }) {
  const router = useRouter();
  const { ready, order, shop } = useOrder(key);
  const now = useNow(30_000);
  const [reason, setReason] = useState<string>(cancelReasons[0]);
  const [busy, setBusy] = useState(false);
  const service = shop ? isService(shop.kind) : false;
  const word = service ? "booking" : "order";
  const under = <p className="d" style={{ fontSize: 30, padding: "40px 0" }}>{order ? `${service ? "Booking" : "Order"} #${order.token}` : ""}</p>;
  const body = () => {
    if (!ready || !order || !shop) return <Loading />;
    if (!canCancel(order, service, now)) {
      return (
        <>
          <p className="d" style={{ fontSize: 26 }}>
            {order.status === "CANCELLED" ? `This ${word} is already cancelled` : `${shop.name} is already on it`}
          </p>
          <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>
            {order.status === "CANCELLED" ? "Nothing more to do." : `You can cancel until the shop accepts it. Call ${shop.name} to change it now.`}
          </p>
          <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
            {isActive(order) && (
              <a className="btn ink lg" href={`tel:+91${shop.phone}`}>
                Call {shop.name}
              </a>
            )}
            <Link className="btn out lg" href={service ? `/booking/${key}` : `/o/${key}`} transitionTypes={["nav-back"]}>
              Back to the {word}
            </Link>
          </div>
        </>
      );
    }
    return (
      <>
        <p className="d" style={{ fontSize: 26 }}>
          Cancel {word} #{order.token}?
        </p>
        <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>
          {lateCancel(order, service, now)
            ? shop.kind === "clinic"
              ? "Thank you for telling the clinic. The time goes to another patient."
              : `${shop.name} has already started on it. Telling them now is much better than not coming; a late cancel counts a little against paying at the counter.`
            : service
              ? "You can cancel up to two hours before."
              : "You can cancel until the shop accepts it."}
        </p>
        <Choices label="Why are you cancelling?" options={cancelReasons.map((r) => ({ value: r, title: r }))} value={reason} onChange={setReason} style={{ marginTop: 14 }} />
        {order.pay === "COMPLETED" && order.method === "UPI" && (
          <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 14, lineHeight: 1.5 }}>
            You paid {inr(order.total)} by UPI. {shop.name} sends it back to the same UPI account, and we message you on WhatsApp when they do.
          </div>
        )}
        {order.pay === "COMPLETED" && order.method === "ONLINE" && (
          <div className="panel" style={{ padding: "14px 16px", marginTop: 14, fontSize: 14, lineHeight: 1.5 }}>
            You paid {inr(order.total)} online. It goes back to the account that paid by itself, and we message you on WhatsApp.
          </div>
        )}
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className={`btn danger lg${busy ? " busy" : ""}`}
            style={{ width: "100%" }}
            onClick={async () => {
              setBusy(true);
              const r = await customerCancel(order, reason.toLowerCase(), service, now);
              setBusy(false);
              if (!r.ok) {
                toast(r.error, { tone: "bad" });
                return;
              }
              setCheckout({ held: null, failedAt: null });
              toast(`${service ? "Booking" : "Order"} #${order.token} cancelled`, { tone: "ok" });
              router.push(service ? "/me/bookings" : "/me/orders", { transitionTypes: ["nav-forward"] });
            }}
          >
            Cancel {word}
          </button>
          <Link className="btn out lg" style={{ width: "100%" }} href={service ? `/booking/${key}` : `/o/${key}`} transitionTypes={["nav-back"]}>
            Keep my {word}
          </Link>
        </div>
      </>
    );
  };
  return (
    <SheetScreen under={under} closeHref={service ? `/booking/${key}` : `/o/${key}`} label={`Cancel ${word}`}>
      {body()}
    </SheetScreen>
  );
}

// ---------- C16 Report a problem ----------

const problems = ["Items missing or wrong", "I paid but the shop says it didn't arrive", "Charged twice", "The shop was closed", "Something else"] as const;

export function ReportProblem({ orderKey: key }: { orderKey: string }) {
  const router = useRouter();
  const { ready, order, shop } = useOrder(key);
  const [reason, setReason] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!ready || !order || !shop) return <Loading />;
  const send = () => {
    if (!reason) {
      setError("Choose what went wrong.");
      (document.querySelector('[role="radiogroup"] [role="radio"]') as HTMLElement | null)?.focus();
      return;
    }
    if (syncMode() === "remote") {
      // The shop and VyapaarMate support see it; it shows in Help with its status.
      const r = deviceClient("customer").mutate("ticket.open", { orderId: order.id, subject: reason, detail: detail.trim() });
      if (!r.ok) return setError(r.error);
    }
    const id = ticketId();
    setProfile((p) => ({ tickets: [{ id, subject: reason, shop: shop.name, detail: `Order #${order.token}. ${detail.trim()}`.trim(), at: Date.now() }, ...p.tickets] }));
    toast(`Report sent. Your ticket is ${id}.`, { tone: "ok", ms: 4500 });
    router.push("/me/help", { transitionTypes: ["nav-forward"] });
  };
  return (
    <div data-form>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href={isService(shop.kind) ? `/booking/${key}` : `/o/${key}`} transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }}>
          Report a problem
        </p>
      </div>
      <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>
        {isService(shop.kind) ? "Booking" : "Order"} #{order.token} from {shop.name}, {dayMonth(order.createdAt)}, {inr(order.total)}
      </p>
      <p style={{ fontWeight: 600, marginTop: 18 }} id="what-wrong">
        What went wrong?
      </p>
      <Choices label="What went wrong?" options={problems.map((p) => ({ value: p, title: p }))} value={reason} onChange={(v) => (setReason(v), setError(null))} style={{ marginTop: 10 }} />
      {error && (
        <p className="field-error" role="alert" style={{ marginTop: 6 }}>
          {error}
        </p>
      )}
      <label className="lbl" style={{ marginTop: 14 }}>
        Tell us more (optional)
        <Inp value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="For example, paid at 12:40 from my SBI account, ref 433912877001." multiline maxLength={500} style={{ height: 80, alignItems: "flex-start" }} />
      </label>
      <DockPortal>
        <button type="button" className="btn signal lg" style={{ width: "100%" }} onClick={send}>
          Send report
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
          You get a ticket number now and a reply within 24 hours.
        </p>
      </DockPortal>
    </div>
  );
}

// ---------- C17 Rate ----------

const tagsFor = (shop: Shop) =>
  shop.kind === "salon" ? ["On time", "Friendly", "Clean", "Good value"] : shop.kind === "kirana" ? ["Packed well", "Fresh", "Ready on time", "Items missing"] : ["Hot and fresh", "Ready on time", "Good packing", "Too spicy"];

export function Rate({ orderKey: key }: { orderKey: string }) {
  const router = useRouter();
  const { ready, order, shop } = useOrder(key);
  const { profile } = useShopState();
  const before = order ? profile.ratings[order.id] : undefined;
  const [stars, setStars] = useState<number | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);
  if (!ready || !order || !shop) return <Loading />;
  const s = stars ?? before?.stars ?? 0;
  const t = tags ?? before?.tags ?? [];
  const n = note ?? before?.note ?? "";
  if (shop.kind === "clinic") {
    return (
      <>
        <Link aria-label="Back" style={back} href="/me/orders" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: 30, marginTop: 14 }}>
          Clinics are never rated
        </h1>
        <p style={{ marginTop: 8 }}>Visits to a doctor are private, so there is nothing to rate here</p>
      </>
    );
  }
  const pick = (v: number) => setStars(Math.max(1, Math.min(5, v)));
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <Link aria-label="Back" style={back} href="/me/orders" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: 26, flex: 1 }} />
        <span className="chip wait">Later release</span>
      </div>
      <ShopBoard shop={shop} size={15} />
      <h1 className="d" style={{ fontSize: 34, marginTop: 18 }}>
        How was your {isService(shop.kind) ? "visit" : "order"}?
      </h1>
      <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>
        {isService(shop.kind) ? "Booking" : "Order"} #{order.token}, {linesText(order.lines, 1).toLowerCase()}
      </p>
      <div role="radiogroup" aria-label="Stars" style={{ display: "flex", gap: 6, marginTop: 22 }}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            ref={(el) => {
              starRefs.current[v] = el;
            }}
            type="button"
            role="radio"
            aria-checked={s === v}
            aria-label={`${v} of 5 stars`}
            tabIndex={(s || 1) === v ? 0 : -1}
            className="shop-star"
            onClick={() => pick(v)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                e.preventDefault();
                pick(v + 1);
                starRefs.current[Math.min(5, v + 1)]?.focus();
              } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                e.preventDefault();
                pick(v - 1);
                starRefs.current[Math.max(1, v - 1)]?.focus();
              }
            }}
          >
            <img src="/clay/star.png" alt="" width={48} height={48} style={{ display: "block", width: 48, height: 48, ...(v > s ? { filter: "grayscale(1)", opacity: 0.35 } : null) }} />
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }} role="group" aria-label="What stood out">
        {tagsFor(shop).map((tag) => (
          <button key={tag} type="button" aria-pressed={t.includes(tag)} className={`chip${t.includes(tag) ? " ink" : ""}`} onClick={() => setTags(t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag])}>
            {tag}
          </button>
        ))}
      </div>
      <label className="lbl" style={{ marginTop: 14 }}>
        A note to the shop (optional)
        <Inp value={n} onChange={(e) => setNote(e.target.value)} placeholder="Write something the owner should know" multiline maxLength={400} style={{ height: 88, alignItems: "flex-start" }} />
      </label>
      <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
        Only the shop sees your note. Clinics are never rated.
      </p>
      <DockPortal>
        <button
          type="button"
          className="btn signal lg"
          style={{ width: "100%" }}
          onClick={() => {
            if (!s) {
              toast("Tap a star first", { tone: "info" });
              starRefs.current[1]?.focus();
              return;
            }
            if (syncMode() === "remote") {
              const r = deviceClient("customer").mutate("order.rate", { orderId: order.id, stars: s, tags: t, note: n.trim() });
              if (!r.ok) return toast(r.error, { tone: "bad" });
            }
            setProfile((p) => ({ ratings: { ...p.ratings, [order.id]: { stars: s, tags: t, note: n.trim(), at: Date.now() } } }));
            toast(syncMode() === "remote" ? `Thanks. ${shop.name} sees your ${s}-star rating.` : `Thanks. ${shop.name} will see your ${s}-star rating when ratings launch.`, { tone: "ok", ms: 4500 });
            router.push("/me/orders", { transitionTypes: ["nav-back"] });
          }}
        >
          Send
        </button>
      </DockPortal>
    </>
  );
}


/**
 * The shop marked the order not collected (or a booking missed). If the customer did come, one
 * tap tells the VyapaarMate team, and the mark stops counting against them while the team looks.
 */
function NoShowNotice({ order, shop }: { order: Order; shop: Shop }) {
  const client = useClient();
  const [busy, setBusy] = useState(false);
  const service = isService(shop.kind);
  const say = () => {
    setBusy(true);
    const r = (syncMode() === "remote" ? deviceClient("customer") : client).mutate("order.dispute", { orderId: order.id });
    setBusy(false);
    if (r.ok) toast("Thank you. The VyapaarMate team will look into it and may call you", { tone: "ok", ms: 5000 });
  };
  return (
    <div className="panel" style={{ marginTop: 18, padding: "14px 16px", fontSize: 15, lineHeight: 1.5 }} role="status">
      <b>{service ? `${shop.name} marked this booking as missed` : `${shop.name} marked this order as not collected`}</b>
      <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
        {order.disputed
          ? "You told us you did. The team is looking into it, and it doesn't count against you meanwhile."
          : service
            ? "If you did come, tell us and the team will sort it out with the shop."
            : "If you did collect it, tell us and the team will sort it out with the shop."}
      </p>
      {!order.disputed && (
        <button type="button" className={`btn out sm${busy ? " busy" : ""}`} style={{ marginTop: 10 }} onClick={say}>
          {service ? "I came" : "I collected it"}
        </button>
      )}
    </div>
  );
}

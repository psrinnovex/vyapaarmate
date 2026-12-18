"use client";

import Link, { useRouter } from "@/ui/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChipFilter, Icon, Inp, Pager, Sheet, toast, usePaged } from "@/ui/vm";
import { useClient, useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { date, inr, phone as phoneText, time } from "@/features/sync/format";
import { canMove, type Order, type OrderStatus, type World } from "@/features/sync/model";
import { waLink } from "@/features/whatsapp";
import {
  COUNTER_SHOP,
  Connecting,
  FlashOnChange,
  counterStep,
  findOrder,
  isToday,
  itemsText,
  mins,
  ordinal,
  payChip,
  shopOrders,
  statusChip,
  stepAt,
  typeWord,
  useClock,
  useKeys,
  useListKeys,
  useScrollHighlight
} from "./live";
import { useNewOrderAlert } from "./new-order";
import { printBill, printKitchen, unconfirmed } from "@/features/print/shop";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };

function useStep() {
  const client = useClient();
  return (order: Order, to: OrderStatus) => {
    if (!canMove(order.status, to)) {
      toast(`Order #${order.token} is ${statusChip(order).text.toLowerCase()}; that step isn't open.`, { tone: "info" });
      return false;
    }
    const result = client.mutate("order.status", { orderId: order.id, status: to });
    if (result.ok) toast(`Order #${order.token} ${to === "ACCEPTED" ? "accepted" : to === "READY" ? "ready" : to === "DELIVERED" ? (order.type === "DINE_IN" ? "served" : "handed over") : to.toLowerCase()}`, { tone: "ok" });
    return result.ok;
  };
}

// ---------- B16 orders board ----------

const FILTERS: { label: string; test: (o: Order) => boolean; tone?: string }[] = [
  { label: "All", test: () => true },
  { label: "Pickup", test: (o) => o.type === "PICKUP" },
  { label: "Eat here", test: (o) => o.type === "DINE_IN" },
  { label: "Pay at counter", test: (o) => o.method === "CASH" && o.pay === "PENDING" },
  { label: "Cancelled", test: (o) => o.status === "CANCELLED", tone: "bad" }
];

function matches(o: Order, q: string) {
  const s = q.trim().toLowerCase().replace(/^#/, "");
  if (!s) return true;
  return String(o.token).startsWith(s) || o.customer.toLowerCase().includes(s) || o.phone.includes(s.replace(/\D/g, "") || "~");
}

export function OrdersBoard() {
  const { world, ready } = useSnapshot();
  const router = useRouter();
  const now = useClock(15_000);
  const step = useStep();
  const alert = useNewOrderAlert();
  const reduce = useReducedMotion();
  const [filter, setFilter] = useState(0);
  const [q, setQ] = useState("");
  const [hlId, setHlId] = useState<string | null>(null);

  const today = useMemo(() => shopOrders(world, COUNTER_SHOP).filter((o) => isToday(o.createdAt, now)).sort((a, b) => b.token - a.token || b.createdAt - a.createdAt), [world, now]);
  const rows = today.filter((o) => FILTERS[filter].test(o) && matches(o, q));
  const paged = usePaged(rows, 25, `${filter}-${q}`);
  const view = paged.rows;
  const listTop = useRef<HTMLDivElement>(null);
  const hl = view.find((o) => o.id === hlId) ?? null;
  useScrollHighlight(hl?.id ?? null);
  const open = (o: Order) => router.push(`/console/orders/${o.id}`, { transitionTypes: ["nav-forward"] });
  useListKeys({
    count: view.length,
    enabled: !alert.open,
    onMove: (d) => {
      const i = hl ? view.indexOf(hl) : -1;
      const next = view[Math.max(0, Math.min(view.length - 1, i < 0 ? 0 : i + d))];
      if (next) setHlId(next.id);
    },
    onOpen: () => hl && open(hl)
  });
  const act = (key: "a" | "r" | "d") => () => {
    const target = hl ?? (key === "a" ? [...rows].reverse().find((o) => o.status === "NEW") : key === "r" ? [...rows].reverse().find((o) => o.status === "ACCEPTED" || o.status === "PREPARING") : [...rows].reverse().find((o) => o.status === "READY"));
    if (!target) return toast("No order for that step. Move the highlight with J and K.", { tone: "info" });
    step(target, key === "a" ? "ACCEPTED" : key === "r" ? "READY" : "DELIVERED");
  };
  useKeys({ a: act("a"), r: act("r"), d: act("d") }, !alert.open);

  return (
    <>
      <div data-head>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
            Orders
          </h1>
          <Inp
            type="search"
            placeholder="Token, name or phone"
            aria-label="Search orders by token, name or phone"
            title="Search (/)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="live-full"
            style={{ width: "280px", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
            pre={<Icon name="search" size={18} />}
          />
          <div role="group" aria-label="Day" style={{ display: "inline-flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px" }}>
            <Link aria-current="page" style={{ padding: "8px 14px", borderRadius: "7px", background: "#fff", fontWeight: "600", textDecoration: "none" }} href="/console/orders">
              Today
            </Link>
            <Link style={{ padding: "8px 14px", color: "#5b6259", fontWeight: "600", textDecoration: "none" }} href="/console/orders/past" transitionTypes={["nav-forward"]}>
              Past orders
            </Link>
          </div>
        </div>
        <ChipFilter
          label="Show"
          index={filter}
          onChange={setFilter}
          items={FILTERS.map((f) => ({ label: `${f.label} ${today.filter(f.test).length}`, tone: f.tone ?? "" }))}
          style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}
        />
      </div>
      {!ready ? (
        <Connecting />
      ) : (
        <div ref={listTop} className="live-scroll" style={{ marginTop: "14px" }}>
          <table className="tbl" style={{ minWidth: "760px" }}>
            <thead>
              <tr>
                <th>Token</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Type</th>
                <th>Payment</th>
                <th style={{ textAlign: "right" }}>Total</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Next step</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {view.map((o) => {
                  const pc = payChip(o);
                  const sc = statusChip(o);
                  const st = counterStep(o);
                  const visits = world.customers[o.customerId]?.orders ?? 1;
                  return (
                    <motion.tr
                      key={o.id}
                      layout={!reduce ? "position" : false}
                      initial={reduce ? false : { opacity: 0, y: -14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={SPRING}
                      data-hl-id={o.id}
                      className={`live-open${hlId === o.id ? " live-hl" : ""}`}
                      style={{ background: o.status === "NEW" ? "#e5f0fb" : undefined }}
                      onClick={(e) => !(e.target as HTMLElement).closest("a, button") && open(o)}
                    >
                      <td className="num" style={{ fontSize: "18px" }}>
                        <Link href={`/console/orders/${o.id}`} transitionTypes={["nav-forward"]} style={{ color: "inherit", textDecoration: "none" }}>
                          #{o.token}
                        </Link>
                      </td>
                      <td>
                        <b>{o.customer}</b>
                        {visits > 1 && o.customer !== "Walk-in" && (
                          <>
                            <br />
                            <span className="muted" style={{ fontSize: "13px" }}>
                              {ordinal(visits)} order
                            </span>
                          </>
                        )}
                      </td>
                      <td>{itemsText(o)}</td>
                      <td>{typeWord(o.type)}</td>
                      <td>
                        <FlashOnChange value={pc.text} className={pc.cls}>
                          {pc.text}
                        </FlashOnChange>
                      </td>
                      <td className="num" style={{ textAlign: "right", fontSize: "17px" }}>
                        {inr(o.total)}
                      </td>
                      <td>
                        <FlashOnChange value={sc.text} className={sc.cls}>
                          {sc.text}
                        </FlashOnChange>
                      </td>
                      <td>
                        {st && (
                          <button type="button" className={st.cls} title={`${st.label} (${st.key.toUpperCase()})`} onClick={() => step(o, st.to)}>
                            {st.short}
                          </button>
                        )}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {!rows.length && (
            <p className="muted" style={{ padding: "16px 12px" }}>
              {q ? `No order today matches "${q}".` : "No orders here yet today."}
            </p>
          )}
          <Pager paged={paged} label="orders" top={listTop} />
        </div>
      )}
      <p className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
        Blue rows are new. The list updates live; nothing needs refreshing.
      </p>
      {alert.sheet}
    </>
  );
}

// ---------- B17 order ----------

function useOrderParam(world: World) {
  const { id } = useParams<{ id: string }>();
  return findOrder(world, COUNTER_SHOP, id, (o) => o.status === "PREPARING" || o.status === "ACCEPTED" || o.status === "READY");
}

const STAGES: { status: OrderStatus; word: string }[] = [
  { status: "NEW", word: "New" },
  { status: "ACCEPTED", word: "Accepted" },
  { status: "PREPARING", word: "Preparing" },
  { status: "READY", word: "Ready" }
];

function Progress({ order, now }: { order: Order; now: number }) {
  const rank = { NEW: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, DELIVERED: 4, CANCELLED: -1 }[order.status];
  // Accepted orders are being made, so the counter shows them as preparing (as on the counter board).
  const at = rank === 1 ? 2 : rank;
  const since = stepAt(order, order.status) ?? order.updatedAt;
  const label = order.status === "DELIVERED" ? `${statusChip(order).text} at ${time(order.updatedAt)}` : order.status === "CANCELLED" ? `Cancelled at ${time(order.updatedAt)}` : null;
  return (
    <>
      <div style={{ display: "flex", gap: "4px", marginTop: "10px" }} role="img" aria-label={label ?? `${STAGES[Math.max(0, at)].word} for ${mins(since, now) || "a moment"}`}>
        {STAGES.map((s, i) => (
          <motion.span
            key={s.status}
            initial={false}
            animate={{ backgroundColor: order.status === "CANCELLED" ? "#fde7e7" : i < at || rank === 4 ? "#06702a" : i === at ? "#8a5a00" : "#dfe3dc" }}
            transition={{ duration: 0.32 }}
            style={{ flex: "1", height: "6px", borderRadius: "3px" }}
          />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginTop: "4px" }} className="muted">
        {label ? (
          <span style={{ color: order.status === "CANCELLED" ? "#c21f1f" : "#06702a", fontWeight: 600 }}>{label}</span>
        ) : (
          STAGES.map((s, i) => (
            <span key={s.status} style={i === at ? { color: "#8a5a00", fontWeight: "600" } : undefined}>
              {i === at && at > 0 ? `${s.word} ${mins(since, now)}` : s.word}
            </span>
          ))
        )}
      </div>
    </>
  );
}

export function OrderBody() {
  const { world, ready } = useSnapshot();
  const client = useClient();
  const now = useClock(15_000);
  const order = useOrderParam(world);
  if (!ready) return <Connecting />;
  if (!order) return <p style={{ padding: "20px 0" }}>This order is not on this device. Go back to the counter.</p>;
  const sc = statusChip(order);
  const shop = world.shops[order.shopId];
  const customer = world.customers[order.customerId];
  const pc = payChip(order);
  const payment = Object.values(world.payments).find((p) => p.orderId === order.id);
  const messages = Object.values(world.messages)
    .filter((m) => m.orderId === order.id)
    .sort((a, b) => a.at - b.at);
  const since = customer ? new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "Asia/Kolkata" }).format(customer.firstAt) : "";
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back to the counter" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console" transitionTypes={["nav-back"]}>
          <Icon name="back" />
        </Link>
        <h1 className="num" style={{ fontSize: "30px", flex: "1", fontWeight: 650 }}>
          #{order.token}
        </h1>
        <FlashOnChange value={sc.text} className={sc.cls}>
          {sc.text}
        </FlashOnChange>
      </div>
      <p style={{ fontWeight: "600", fontSize: "18px", marginTop: "4px" }}>
        {order.customer}{" "}
        <span className="muted" style={{ fontWeight: "400", fontSize: "14px" }}>
          {typeWord(order.type)}, ordered {time(order.createdAt)}
          {isToday(order.createdAt, now) ? "" : `, ${date(order.createdAt)}`}
        </span>
      </p>
      <Progress order={order} now={now} />
      <div style={{ marginTop: "14px" }}>
        {order.lines.map((line) => {
          const food = world.items[line.itemId]?.food;
          return (
            <p key={line.itemId} style={{ display: "flex", gap: "10px", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #dfe3dc" }}>
              {food && <span className={food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg"} role="img" aria-label={food === "VEG" ? "Veg" : food === "EGG" ? "Egg" : "Non-veg"} />}
              <span style={{ flex: "1", fontWeight: "600" }}>{line.name}</span>
              <span className="num" style={{ fontSize: "17px" }}>
                ×{line.qty}
              </span>
              <span className="num" style={{ fontSize: "17px", width: "64px", textAlign: "right" }}>
                {inr(line.price * line.qty)}
              </span>
            </p>
          );
        })}
      </div>
      {order.note && (
        <p className="panel" style={{ padding: "10px 12px", marginTop: "10px", fontSize: "14px" }}>
          <b>Note:</b> {order.note}
        </p>
      )}
      {order.status === "CANCELLED" && (
        <p className="chip bad" style={{ height: "auto", padding: "10px 12px", borderRadius: 10, marginTop: 10, display: "block", fontSize: 14 }}>
          Cancelled: {order.cancelReason || "no reason given"}
        </p>
      )}
      <div className="card" style={{ padding: "12px 14px", marginTop: "10px", fontSize: "14px", display: "grid", gap: "6px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>Payment</span>
          <FlashOnChange value={order.pay} className={pc.cls}>
            {order.pay === "COMPLETED" && payment ? `${order.method === "UPI" ? "UPI received" : order.method === "ONLINE" ? "Paid online" : "Cash taken"}, ${time(payment.at)}` : pc.text}
          </FlashOnChange>
        </p>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">{order.method === "UPI" ? `UPI to ${shop?.upi}` : order.method === "ONLINE" ? "Online, through your payment account" : "Cash at the counter"}</span>
          <span className="num" style={{ fontSize: "18px" }}>
            {inr(order.total)}
          </span>
        </p>
        {order.pay === "PENDING" && order.status !== "CANCELLED" && order.claim && (
          <p className={order.claim.open ? "" : "muted"} style={{ fontSize: 14 }}>
            {order.claim.open
              ? `${order.customer} says they paid${order.claim.ref ? `, UPI reference ${order.claim.ref}` : ""}. Check your UPI app first`
              : "You said it hasn't arrived. The customer was told"}
          </p>
        )}
        {order.pay === "PENDING" && order.status !== "CANCELLED" && (
          <div style={{ display: "grid", gridTemplateColumns: order.claim?.open ? "1fr 1fr 1fr" : "1fr 1fr", gap: 8 }}>
            <button type="button" className="btn out sm" onClick={() => client.mutate("payment.record", { orderId: order.id, method: "CASH" }).ok && toast(`${inr(order.total)} cash taken for #${order.token}`, { tone: "ok" })}>
              Cash received
            </button>
            <button type="button" className="btn out sm" onClick={() => client.mutate("payment.record", { orderId: order.id, method: "UPI", ...(order.claim?.ref ? { ref: order.claim.ref } : {}) }).ok && toast(`${inr(order.total)} UPI received for #${order.token}`, { tone: "ok" })}>
              UPI received
            </button>
            {order.claim?.open && (
              <button type="button" className="btn ghost sm" onClick={() => client.mutate("payment.unconfirmed", { orderId: order.id }).ok && toast(`${order.customer} is told it hasn't arrived`, { tone: "info" })}>
                Not yet
              </button>
            )}
          </div>
        )}
        <hr className="rule" />
        <p style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>Customer</span>
          <span>{customer ? `${customer.orders} ${customer.orders === 1 ? "order" : "orders"} since ${since}` : order.customer}</span>
        </p>
        <p className="muted">
          {order.phone ? `${phoneText(order.phone)}. Order updates on WhatsApp: ${customer?.updates ? "yes" : "no"}. Offers: ${customer?.offers ? "yes" : "no"}.` : "At the counter, no number given"}
        </p>
      </div>
      {messages.length > 0 && (
        <>
          <p className="muted" style={{ fontSize: "13px", fontWeight: "600", marginTop: "14px" }}>
            WhatsApp updates
          </p>
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const link = m.status === "FAILED" && customer ? waLink(customer.phone, m.text) : null;
              return (
                <motion.div key={m.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: "4px" }}>
                  <p style={{ fontSize: "14px", display: "flex", gap: "8px", alignItems: "center" }}>
                    <Icon name="chat" size={16} />
                    <span style={{ flex: 1 }}>{m.text.replace(`${shop?.name}: `, "")}</span>
                    <FlashOnChange value={m.status} className="muted" style={{ marginLeft: "auto", fontSize: "12px", whiteSpace: "nowrap" }}>
                      {{ QUEUED: "Sending", SENT: "Sent", DELIVERED: "Delivered", READ: "Read", FAILED: "Not sent", CANCELLED: "Not sent", RECEIVED: "Reply" }[m.status]}
                    </FlashOnChange>
                  </p>
                  {link && (
                    <a
                      className="btn out sm"
                      style={{ marginTop: "6px", marginLeft: "24px" }}
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-send-by-hand
                      onClick={() => {
                        const r = client.mutate("message.sent", { messageId: m.id });
                        if (!r.ok && r.error) toast(r.error, { tone: "bad" });
                      }}
                    >
                      <Icon name="chat" size={16} />
                      Send on WhatsApp
                    </a>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </>
      )}
    </>
  );
}

export function OrderDock() {
  const { world, pending } = useSnapshot();
  const router = useRouter();
  const step = useStep();
  const order = useOrderParam(world);
  const st = order ? counterStep(order) : null;
  useKeys({
    a: () => order && step(order, "ACCEPTED"),
    r: () => order && step(order, "READY"),
    d: () => order && step(order, "DELIVERED"),
    c: () => order && (order.status === "CANCELLED" || order.status === "DELIVERED" ? undefined : router.push(`/console/orders/${order.id}/cancel`))
  });
  if (!order) return null;
  const shop = world.shops[order.shopId];
  const done = order.status === "DELIVERED" || order.status === "CANCELLED";
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      {st ? (
        <button type="button" className={`btn ${st.key === "d" && order.status === "READY" ? "ink" : "signal"} lg`} title={`${st.label} (${st.key.toUpperCase()})`} onClick={() => step(order, st.to)}>
          {st.label}
        </button>
      ) : (
        <Link className="btn out lg" href="/console" transitionTypes={["nav-back"]}>
          Back to the counter
        </Link>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" }}>
        <button type="button" className="btn out sm" onClick={() => shop && void printBill(order, shop, world, { unconfirmed: unconfirmed({ pending }, order.id) })} title="Print the bill">
          <Icon name="print" size={16} />
          Print
        </button>
        {order.phone ? (
          <a className="btn out sm" href={`tel:+91${order.phone}`} title={`Call ${order.customer}`}>
            <Icon name="phone" size={16} />
            Call
          </a>
        ) : (
          <button type="button" className="btn out sm" aria-disabled="true" title="No number on this bill">
            <Icon name="phone" size={16} />
            Call
          </button>
        )}
        {done ? (
          <button type="button" className="btn out sm" aria-disabled="true" style={{ color: "#c21f1f", borderColor: "#c21f1f" }}>
            Cancel
          </button>
        ) : (
          <Link className="btn out sm" style={{ color: "#c21f1f", borderColor: "#c21f1f" }} href={`/console/orders/${order.id}/cancel`} transitionTypes={["nav-forward"]} title="Cancel the order (C)">
            Cancel
          </Link>
        )}
      </div>
      {shop && order.status !== "CANCELLED" && (
        <button type="button" className="btn ghost sm" onClick={() => void printKitchen(order, shop, true)}>
          Print kitchen ticket
        </button>
      )}
      {shop && <NotCollected order={order} booking={shop.kind === "salon" || shop.kind === "clinic"} />}
    </div>
  );
}

/**
 * The customer never came for an unpaid order: marking it frees the shop, costs no fees, tells the
 * customer (who can say they did come), and counts against paying at the counter (not at clinics).
 * Opens 30 minutes after the order was ready, or 15 minutes after a booking's time.
 */
function NotCollected({ order, booking }: { order: Order; booking: boolean }) {
  const client = useClient();
  const [sure, setSure] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  if (order.source === "counter" || order.pay !== "PENDING" || order.status === "CANCELLED" || order.status === "DELIVERED") return null;
  const ready = [...order.steps].reverse().find((s) => s.status === "READY")?.at;
  const opens = booking ? (order.slot ? order.slot + 15 * 60_000 : null) : ready ? ready + 30 * 60_000 : null;
  if (!opens) return null;
  const word = booking ? "Didn't come" : "Not collected";
  if (now < opens) {
    return (
      <p className="muted" style={{ fontSize: 13, textAlign: "center" }}>
        {word} opens at {time(opens)} if they haven&apos;t come
      </p>
    );
  }
  return sure ? (
    <div className="panel" style={{ padding: "10px 12px", display: "grid", gap: 8 }}>
      <p style={{ fontSize: 14 }}>Mark #{order.token} as {word.toLowerCase()}? The customer is told and can say they did come. No fees for this order</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button type="button" className="btn danger sm" onClick={() => client.mutate("order.noshow", { orderId: order.id }).ok && toast(`#${order.token} marked ${word.toLowerCase()}`, { tone: "ok" })}>
          Yes, mark it
        </button>
        <button type="button" className="btn out sm" onClick={() => setSure(false)}>
          Keep waiting
        </button>
      </div>
    </div>
  ) : (
    <button type="button" className="btn ghost sm" style={{ color: "#c21f1f" }} onClick={() => setSure(true)}>
      {word}
    </button>
  );
}

// ---------- B18 cancel and refund ----------

const REASONS = ["An item ran out", "The customer asked", "We're closing early", "Something else"];

export function CancelSheet() {
  const { world, ready } = useSnapshot();
  const client = useClient();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const order = findOrder(world, COUNTER_SHOP, id);
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState(0);
  const [other, setOther] = useState("");
  const [error, setError] = useState("");
  const otherRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const after = useRef<"back" | "order">("back");

  useEffect(() => {
    if (open) return;
    const t = window.setTimeout(() => {
      if (after.current === "order" && order) router.replace(`/console/orders/${order.id}`);
      else if (window.history.length > 1) router.back();
      else router.push(order ? `/console/orders/${order.id}` : "/console");
    }, 220);
    return () => window.clearTimeout(t);
  }, [open, order, router]);

  const paid = order?.pay === "COMPLETED";
  const first = order?.customer.split(" ")[0] ?? "";
  const payment = order ? Object.values(world.payments).find((p) => p.orderId === order.id && p.status === "COMPLETED") : undefined;

  const confirm = () => {
    if (!order) return;
    const text = reason === 3 ? other.trim() : REASONS[reason];
    if (reason === 3 && text.length < 3) {
      setError("Write the reason the customer will see.");
      otherRef.current?.focus();
      return;
    }
    const result = client.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: text });
    if (!result.ok) return;
    toast(
      !paid
        ? `Order #${order.token} cancelled. ${first} gets a WhatsApp message.`
        : order.method === "ONLINE"
          ? `Order #${order.token} cancelled. ${inr(order.total)} goes back by itself.`
          : syncMode() === "remote"
            ? `Order #${order.token} cancelled and the refund marked sent. ${first} gets a WhatsApp message.`
            : `Order #${order.token} cancelled. Demo: no money moved; refund marked sent.`,
      { tone: "ok", ms: 4200 }
    );
    after.current = "order";
    setOpen(false);
  };

  const pick = (i: number, focus = false) => {
    const n = (i + REASONS.length) % REASONS.length;
    setReason(n);
    setError("");
    if (focus) radios.current[n]?.focus();
  };

  const closed = order && (order.status === "CANCELLED" || order.status === "DELIVERED");
  return (
    <div className="vm" style={{ minHeight: "100dvh", flex: "1 1 auto" }}>
      <div aria-hidden inert style={{ maxWidth: 560, margin: "0 auto", padding: "40px 20px 0", opacity: 0.35 }}>
        <p className="d" style={{ fontSize: "30px" }}>
          Order #{order?.token ?? ""}
        </p>
      </div>
      <Sheet open={open && ready} onClose={() => setOpen(false)} label={order ? `Cancel order #${order.token}` : "Cancel order"}>
        {!order ? (
          <p>This order is not on this device</p>
        ) : closed ? (
          <>
            <p className="d" style={{ fontSize: "26px" }}>
              Order #{order.token} is already {statusChip(order).text.toLowerCase()}
            </p>
            <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
              {order.status === "CANCELLED" ? `Reason: ${order.cancelReason}.` : "Finished orders can't be cancelled."}
            </p>
            <button type="button" className="btn out lg" style={{ width: "100%", marginTop: 16 }} data-autofocus onClick={() => setOpen(false)}>
              Back
            </button>
          </>
        ) : (
          <>
            <p className="d" style={{ fontSize: "26px" }}>
              Cancel order #{order.token}?
            </p>
            <p className="muted" style={{ fontSize: "14px", marginTop: "6px" }}>
              {order.customer}, {inr(order.total)}, {paid ? `paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}${payment ? ` at ${time(payment.at)}` : ""}` : "not paid yet"}
            </p>
            <p style={{ fontWeight: "600", marginTop: "14px" }} id="reason-label">
              Reason, shown to the customer
            </p>
            <div role="radiogroup" aria-labelledby="reason-label">
              {REASONS.map((r, i) => {
                const on = i === reason;
                return (
                  <button
                    key={r}
                    ref={(el) => {
                      radios.current[i] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on ? 0 : -1}
                    data-autofocus={on ? "" : undefined}
                    className={on ? "slip" : "card"}
                    onClick={() => pick(i)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                        e.preventDefault();
                        pick(i + 1, true);
                      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                        e.preventDefault();
                        pick(i - 1, true);
                      }
                    }}
                    style={{ padding: on ? "12px 14px" : "13px 15px", marginTop: "8px", display: "flex", gap: "12px", alignItems: "center", width: "100%", font: "inherit", textAlign: "left" }}
                  >
                    <span style={{ width: "22px", height: "22px", borderRadius: "50%", border: on ? "2px solid #000" : "2px solid #7c847a", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {on && <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#000" }} />}
                    </span>
                    <span style={{ flex: "1", lineHeight: "1.35" }}>{r}</span>
                  </button>
                );
              })}
            </div>
            {reason === 3 && (
              <div style={{ marginTop: 8 }}>
                <Inp ref={otherRef} aria-label="Reason in your words" placeholder="For example: gas ran out" value={other} invalid={!!error} onChange={(e) => (setOther(e.target.value), setError(""))} onBlur={() => other.trim().length > 0 && other.trim().length < 3 && setError("Write the reason the customer will see.")} />
                {error && (
                  <p className="field-error" role="alert" style={{ marginTop: 6 }}>
                    {error}
                  </p>
                )}
              </div>
            )}
            {paid && (
              <>
                <p style={{ fontWeight: "600", marginTop: "16px" }}>Refund {inr(order.total)}</p>
                <div className="card" style={{ padding: "12px 14px", marginTop: "8px", fontSize: "14px", lineHeight: "1.45" }}>
                  {order.method === "UPI" ? (
                    <>
                      <b>Send it back from your UPI app</b> to the UPI ID that paid (ref <span className="num" style={{ fontSize: "15px" }}>{payment?.ref ?? "on the payment"}</span>), then tap the button below. {first} gets a WhatsApp message.
                    </>
                  ) : order.method === "ONLINE" ? (
                    <>
                      <b>It goes back by itself</b> through your payment account, to the account that paid. {first} gets a WhatsApp message.
                    </>
                  ) : (
                    <>
                      <b>Give {inr(order.total)} back in cash</b> at the counter, then tap the button below. {first} gets a WhatsApp message.
                    </>
                  )}
                </div>
              </>
            )}
            <div style={{ display: "grid", gap: "8px", marginTop: "14px" }}>
              <button type="button" className="btn danger lg" style={{ width: "100%" }} onClick={confirm}>
                {paid ? (order.method === "UPI" ? `Open UPI app to refund ${inr(order.total)}` : `Cancel and refund ${inr(order.total)}`) : `Cancel order #${order.token}`}
              </button>
              <button type="button" className="btn out lg" style={{ width: "100%" }} onClick={() => setOpen(false)}>
                Keep the order
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

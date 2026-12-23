"use client";

import Link, { useRouter } from "@/ui/link";
import { Fragment, useMemo, useState } from "react";
import { Icon, Inp, Seg, toast } from "@/ui/vm";
import { Flash, useNow, useSnapshot } from "@/features/sync/react";
import { inr, phone as fmtPhone, time } from "@/features/sync/format";
import { PLAN_NAMES, type PlanId } from "@/features/billing/plans";
import { cleanPhone, istDay, statusWord, type Order, type Payment, type Shop, type Ticket, type World } from "@/features/sync/model";
import type { GatewayEvent, RefundOpen } from "@/server/admin/payments";
import { MIN } from "./data";
import { PageLink, useAct, useCan, useOpens } from "./can";
import { dm, KV, Num, Row, Rows, useRowNav } from "./kit";
import { useReady } from "./live";
import { useAdminLive } from "./team-live";

function find(world: World, raw: string): Order[] {
  const q = raw.trim();
  if (!q) return [];
  const orders = Object.values(world.orders);
  const byId = world.orders[q];
  if (byId) return [byId];
  const ref = Object.values(world.payments).filter((p) => p.ref.toLowerCase() === q.toLowerCase());
  if (ref.length) return ref.map((p) => world.orders[p.orderId]).filter(Boolean);
  const digits = q.replace(/\D/g, "");
  const phone = cleanPhone(q);
  if (phone.length === 10 && /^[\d\s+\-]+$/.test(q)) return orders.filter((o) => o.phone === phone).sort((a, b) => b.createdAt - a.createdAt);
  const token = q.match(/#?(\d{2,4})\b/);
  if (token) {
    const words = q.replace(token[0], "").replace(/\b(at|in)\b/gi, "").trim().toLowerCase();
    return orders
      .filter((o) => o.token === Number(token[1]))
      .filter((o) => !words || world.shops[o.shopId]?.name.toLowerCase().includes(words) || world.shops[o.shopId]?.slug.includes(words))
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  if (digits.length >= 4) return orders.filter((o) => o.phone.includes(digits)).sort((a, b) => b.createdAt - a.createdAt);
  const name = q.toLowerCase();
  return orders.filter((o) => o.customer.toLowerCase().includes(name)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
}

const tone = (o: Order) => (o.status === "DELIVERED" ? "ok" : o.status === "CANCELLED" ? "bad" : o.status === "NEW" ? "new" : "wait");

function timeline(world: World, shop: Shop, order: Order, payment: Payment | undefined) {
  const hasReady = Object.values(world.messages).some((m) => m.orderId === order.id && m.text.includes("ready"));
  const lines = order.steps.map((s) => ({
    at: s.at,
    text: s.status === "NEW" ? "Placed" : s.status === "READY" && hasReady ? `${statusWord(shop.kind, "READY", order.type)}, WhatsApp sent` : s.status === "CANCELLED" ? `Cancelled: ${order.cancelReason || "no reason given"}` : statusWord(shop.kind, s.status, order.type)
  }));
  if (payment) lines.push({ at: payment.at, text: payment.method === "UPI" ? `Paid by UPI, Received tapped by ${shop.owner.split(" ")[0]}` : payment.method === "ONLINE" ? "Paid online, confirmed by the gateway" : `Cash marked received by ${shop.owner.split(" ")[0]}` });
  return lines.sort((a, b) => a.at - b.at);
}

/** Open tickets this order could belong to: about the order, its shop, or from its customer. Newest first. */
function ticketsFor(world: World, order: Order): Ticket[] {
  return Object.values(world.tickets)
    .filter((t) => t.status !== "RESOLVED" && (t.orderId === order.id || t.shopId === order.shopId || t.aboutShop === order.shopId || (!!t.phone && t.phone === order.phone) || (!!t.contact && t.contact === order.phone)))
    .sort((a, b) => b.at - a.at);
}

const refOf = (t: Ticket) => t.id.toUpperCase();

export function OrdersLookup({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const world = useSnapshot().world;
  const ready = useReady();
  const act = useAct();
  const can = useCan();
  const [value, setValue] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [pickIndex, setPickIndex] = useState(0);
  const [pickTicket, setPickTicket] = useState("");

  const matches = useMemo(() => (ready ? find(world, query) : []), [world, query, ready]);
  const [active, setActive] = useRowNav(matches.length > 1 ? matches.length : 0, (i) => setPickIndex(i));
  const order = matches[Math.min(pickIndex, matches.length - 1)] ?? null;
  const shop = order ? world.shops[order.shopId] : null;
  const payment = order ? Object.values(world.payments).find((p) => p.orderId === order.id) : undefined;
  const candidates = order ? ticketsFor(world, order) : [];
  const linkedTo = order ? Object.values(world.cases).filter((c) => c.orderId === order.id && world.tickets[c.id]).map((c) => world.tickets[c.id]) : [];
  const target = candidates.find((t) => t.id === pickTicket) ?? candidates.find((t) => !linkedTo.includes(t)) ?? null;

  const submit = () => {
    setQuery(value.trim());
    setPickIndex(0);
    setActive(-1);
  };

  return (
    <>
      <form
        noValidate
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        style={{ display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}
      >
        <label className="lbl" style={{ marginTop: "0px", flex: "1 1 420px" }}>
          <Inp value={value} onChange={(e) => setValue(e.target.value)} type="search" aria-label="Token with shop, customer phone, or UPI reference" title="Search (/)" style={{ height: "48px", gap: "8px" }} pre={<Icon name="search" size={18} />} />
        </label>
        <button className="btn ink lg" type="submit">Find</button>
      </form>
      <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>Token with shop, customer phone, or UPI reference. Use it to answer a ticket.</p>
      {ready && query && !matches.length && (
        <div className="panel" style={{ padding: "14px 16px", marginTop: "18px", fontSize: 15 }}>
          No order matches &quot;{query}&quot;. Try the token with the shop name (&quot;#108 Annapurna&quot;), the customer&apos;s 10-digit phone, or the UPI reference from their bank app.
        </div>
      )}
      {matches.length > 1 && (
        <div style={{ overflowX: "auto", marginTop: 18 }}>
          <p className="muted" style={{ fontSize: 14 }}>{matches.length} orders match. Pick one (j/k, Enter).</p>
          <table className="tbl" style={{ minWidth: 640, marginTop: 6 }}>
            <thead><tr><th>Order</th><th>Shop</th><th>Customer</th><th>Placed</th><th style={{ textAlign: "right" }}>Total</th></tr></thead>
            <tbody>
              <Rows ready={ready}>
                {matches.slice(0, 20).map((o, i) => (
                  <Row key={o.id} sig={o.status} index={i} active={i === active || (active < 0 && o === order)} onClick={() => setPickIndex(i)} style={{ cursor: "pointer" }}>
                    <td><b>#{o.token}</b></td>
                    <td>{world.shops[o.shopId]?.name}</td>
                    <td>{o.customer}</td>
                    <td>{dm(o.createdAt)}, {time(o.createdAt)}</td>
                    <td style={{ textAlign: "right" }}><b className="num" style={{ fontSize: 16 }}>{inr(o.total)}</b></td>
                  </Row>
                ))}
              </Rows>
            </tbody>
          </table>
        </div>
      )}
      {order && shop && (
        <>
          <div className="slip" style={{ padding: "18px", marginTop: "18px" }}>
            <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span className="d" style={{ fontSize: "26px" }}>#{order.token} at {shop.name}</span>
              <Flash id={order.id}><span className={`chip ${tone(order)}`}>{statusWord(shop.kind, order.status, order.type)}</span></Flash>
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "10px" }}>
              <section style={{ flex: "1 1 320px", minWidth: "0" }}>
                <div style={{ fontSize: "15px" }}>
                  <KV k="Customer">{order.customer}, {fmtPhone(order.phone)}</KV>
                  <KV k="Placed">{dm(order.createdAt)}, {time(order.createdAt)}</KV>
                  <KV k="Items">{order.lines.map((l) => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join(", ")}</KV>
                  <KV k="Total">{inr(order.total)}</KV>
                  <KV k="Payment">
                    <Flash id={payment?.id ?? `${order.id}-pay`}>
                      {payment
                        ? payment.method === "UPI"
                          ? `UPI to ${shop.upi}, ref ${payment.ref}${payment.status === "REFUNDED" ? ", refunded" : ""}`
                          : payment.method === "ONLINE"
                            ? `Online through the shop's payment account, ref ${payment.ref}${payment.status === "REFUNDED" ? ", refunded" : ""}`
                            : `Cash at counter${payment.status === "REFUNDED" ? ", refunded" : ""}`
                        : `Not paid yet (${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"})`}
                    </Flash>
                  </KV>
                </div>
              </section>
              <section style={{ flex: "1 1 320px", minWidth: "0" }}>
                <p style={{ fontWeight: "600" }}>Timeline</p>
                <div style={{ marginTop: "6px" }}>
                  {timeline(world, shop, order, payment).map((t, i, all) => (
                    <div key={`${t.text}-${t.at}`} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < all.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>{t.text}<br /><span className="muted" style={{ fontSize: "14px" }}>{time(t.at)}</span></span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
          <div style={{ display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap", alignItems: "center" }}>
            {linkedTo.length > 0 && (
              <span className="muted" style={{ fontSize: 14 }}>
                Linked to{" "}
                {linkedTo.map((t, i) => (
                  <Fragment key={t.id}>
                    {i > 0 && ", "}
                    <PageLink href={`/admin/support/${t.id}`}>{refOf(t)}</PageLink>
                  </Fragment>
                ))}
              </span>
            )}
            {target && can("case.link") && (
              <>
                {candidates.length > 1 && (
                  <span className="inp" style={{ height: 36, fontSize: 14, maxWidth: 320 }}>
                    <select aria-label="Ticket to link" value={target.id} onChange={(e) => setPickTicket(e.target.value)}>
                      {candidates.map((t) => (
                        <option key={t.id} value={t.id}>{refOf(t)}: {t.subject.slice(0, 48)}</option>
                      ))}
                    </select>
                  </span>
                )}
                <button
                  type="button"
                  className="btn out sm"
                  onClick={() => {
                    if (!act("case.link", { ticketId: target.id, orderId: order.id })) return;
                    toast(`Order #${order.token} linked to ${refOf(target)}`, { tone: "ok" });
                    router.push(`/admin/support/${target.id}`, { transitionTypes: ["nav-forward"] });
                  }}
                >
                  Link to {refOf(target)}
                </button>
              </>
            )}
            {!candidates.length && !linkedTo.length && <span className="muted" style={{ fontSize: 14 }}>No open ticket about this order, its shop or its customer</span>}
            {can("shops.see") && <Link className="btn out sm" href={`/admin/shops/${shop.slug}`} transitionTypes={["nav-forward"]}>Open the shop</Link>}
          </div>
        </>
      )}
    </>
  );
}

// ---------- Payments (A08) ----------
interface PayRow {
  id: string;
  at: number;
  shop: string;
  event: string;
  amount: number | null;
  state: { text: string; tone: string };
  /** Orders lookup query, or a shop page. */
  open: { order: string } | { shop: string } | null;
}

const cycleWord = (c: string | null) => (c === "year" ? "yearly" : "monthly");

/** One gateway webhook, in words. */
function gatewayRow(world: World, e: GatewayEvent): PayRow {
  const shop = e.shopId ? world.shops[e.shopId] : null;
  const order = e.orderId ? world.orders[e.orderId] : null;
  const plan = e.plan ? `${PLAN_NAMES[e.plan as PlanId] ?? e.plan} ${cycleWord(e.cycle)}` : null;
  const status = e.status.toLowerCase();
  const own = e.gateway.includes(":") ? "shop's Cashfree" : e.gateway === "sandbox" ? "test gateway" : "Cashfree";
  const event =
    e.kind === "mandate"
      ? `AutoPay mandate ${status}, ${own}`
      : e.kind === "refund"
        ? `Refund ${status}${order ? `, order #${order.token}` : ""}, ${own}`
        : e.kind === "charge"
          ? `AutoPay charge ${status}${plan ? `, ${plan}` : ""}, ${own}`
          : order
            ? `Online payment ${status}, order #${order.token}, ${own}`
            : `Plan payment ${status}${plan ? `, ${plan}` : ""}, ${own}`;
  const state =
    e.state === "failed" ? { text: "Webhook not handled", tone: "bad" } : e.state === "waiting" ? { text: "Processing", tone: "wait" } : /fail|cancel|expire/.test(status) ? { text: "Handled, payment failed", tone: "bad" } : { text: "Handled", tone: "ok" };
  return {
    id: `wh-${e.id}`,
    at: e.at,
    shop: shop?.name ?? (e.shopId ? e.shopId : "VyapaarMate"),
    event,
    amount: e.amount,
    state,
    open: order ? { order: order.id } : shop ? { shop: shop.slug } : null
  };
}

export function PaymentsBoard() {
  const router = useRouter();
  const opens = useOpens();
  const world = useSnapshot().world;
  const ready = useReady();
  const now = useNow(30_000);
  const [view, setView] = useState(1);
  const gateway = useAdminLive<{ events: GatewayEvent[]; refunds: RefundOpen[] }>("/api/v2/admin/payments", 15_000);

  const { rows, kpi } = useMemo(() => {
    const out: PayRow[] = [];
    const day = now ? istDay(now) : "";
    for (const p of Object.values(world.payments)) {
      const shop = world.shops[p.shopId];
      out.push({
        id: p.id,
        at: p.at,
        shop: shop?.name ?? p.shopId,
        event: p.status === "REFUNDED" ? `Refund, order #${p.token}` : p.method === "UPI" ? `Received tap, order #${p.token}` : p.method === "ONLINE" ? `Paid online, order #${p.token}` : `Cash marked received, order #${p.token}`,
        amount: p.amount,
        state: p.status === "REFUNDED" ? { text: "Refunded", tone: "new" } : { text: "Matched", tone: "ok" },
        open: { order: p.orderId }
      });
    }
    const late = Object.values(world.orders).filter((o) => o.pay === "PENDING" && o.status !== "CANCELLED" && now && now - o.createdAt > 15 * MIN);
    for (const o of late) out.push({ id: `late-${o.id}`, at: o.createdAt, shop: world.shops[o.shopId]?.name ?? o.shopId, event: `Waiting for a Received tap, order #${o.token}`, amount: o.total, state: { text: "Shop to confirm", tone: "wait" }, open: { order: o.id } });
    const events = gateway.data?.events ?? [];
    // A handled online payment for an order is already a row above (the shop's matched payment).
    for (const e of events) if (!(e.state === "handled" && e.kind === "payment" && e.orderId && world.orders[e.orderId]?.pay === "COMPLETED")) out.push(gatewayRow(world, e));
    const refunds = gateway.data?.refunds ?? [];
    for (const r of refunds) {
      const order = world.orders[r.orderId];
      out.push({ id: `rf-${r.id}`, at: r.at, shop: world.shops[r.shopId]?.name ?? r.shopId, event: `Refund in progress${order ? `, order #${order.token}` : ""}`, amount: r.amount, state: { text: "Refund pending", tone: "wait" }, open: { order: r.orderId } });
    }
    out.sort((a, b) => b.at - a.at);
    const confirmed = Object.values(world.payments).filter((p) => p.status === "COMPLETED" && day && istDay(p.at) === day).length;
    const failed = events.filter((e) => e.state === "failed" && day && istDay(e.at) === day).length;
    return { rows: out, kpi: { confirmed, late: late.length, webhooks: gateway.data ? failed : null, refunds: gateway.data ? refunds.length : null } };
  }, [world, now, gateway.data]);

  const shown = (view === 1 ? rows.filter((r) => r.state.tone !== "ok") : rows).slice(0, 60);
  const open = (i: number) => {
    const r = shown[i];
    if (!r?.open) return;
    if ("order" in r.open) router.push(`/admin/orders?q=${encodeURIComponent(r.open.order)}`, { transitionTypes: ["nav-forward"] });
    else if (opens("/admin/shops")) router.push(`/admin/shops/${r.open.shop}`, { transitionTypes: ["nav-forward"] });
  };
  const [active, setActive] = useRowNav(shown.length, open);

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>Payments</h1>
        <Seg
          index={view}
          onChange={(i) => {
            setView(i);
            setActive(-1);
          }}
          label="Which payments"
          style={{ display: "inline-flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "0px", fontSize: "15px", whiteSpace: "nowrap" }}
          onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" }}
          offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
          items={[<Fragment key={0}>All</Fragment>, <Fragment key={1}>Needs a look</Fragment>]}
        />
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>Shop payments go from customers straight to each shop. We only see confirmations and gateway events, to help with tickets.</p>
      {gateway.error && <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Gateway events didn&apos;t load: {gateway.error}</p>}
      <div className="adm-tiles" style={{ marginTop: "16px" }}>
        {[
          ["Confirmed today", kpi.confirmed],
          ["Waiting for a Received tap over 15 min", kpi.late],
          ["Webhook failures today", kpi.webhooks],
          ["Refunds in progress", kpi.refunds]
        ].map(([label, n]) => (
          <div key={label} className="panel" style={{ padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={ready && now ? (n as number | null) : null} /></p>
          </div>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "900px" }}>
          <thead><tr><th>When</th><th>Shop</th><th>Event</th><th style={{ textAlign: "right" }}>Amount</th><th>State</th></tr></thead>
          <tbody>
            <Rows ready={ready && !!now}>
              {shown.map((r, i) => (
                <Row key={r.id} sig={r.state.text} active={i === active} index={i} onClick={() => setActive(i)}>
                  <td style={{ whiteSpace: "nowrap" }}>{time(r.at)}</td>
                  <td>{r.shop}</td>
                  <td>{r.event}</td>
                  <td style={{ textAlign: "right" }}>{r.amount !== null && <b className="num" style={{ fontSize: "16px" }}>{inr(r.amount)}</b>}</td>
                  <td><span className={`chip ${r.state.tone}`}>{r.state.text}</span></td>
                </Row>
              ))}
            </Rows>
            {ready && !shown.length && <tr><td colSpan={5} className="muted">Nothing needs a look. New payments appear here as they land.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>Enter on a row opens the order in Orders lookup, or the shop for a plan payment</p>
    </>
  );
}

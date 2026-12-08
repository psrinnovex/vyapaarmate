"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { Icon, Inp, Seg, toast } from "@/ui/vm";
import { Flash, useNow, useSnapshot } from "@/features/sync/react";
import { inr, phone as fmtPhone, time } from "@/features/sync/format";
import { cleanPhone, istDay, statusWord, type Order, type Payment, type Shop, type World } from "@/features/sync/model";
import { MIN, PAY_EVENTS } from "./data";
import { dm, KV, Num, Row, Rows, useRowNav } from "./kit";
import { useReady, useTickets } from "./live";
import { audit, update, useAdmin } from "./store";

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

export function OrdersLookup({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const world = useSnapshot().world;
  const ready = useReady();
  const tickets = useTickets();
  const [typed, setTyped] = useState<string | null>(initial || null);
  const [searched, setSearched] = useState<string | null>(initial || null);
  const [pickIndex, setPickIndex] = useState(0);

  const sample = useMemo(() => {
    const paid = Object.values(world.payments).filter((p) => p.shopId === "s_sai" && p.method === "UPI" && p.status === "COMPLETED").sort((a, b) => b.at - a.at)[0];
    return paid?.ref ?? "";
  }, [world.payments]);
  const value = typed ?? sample;
  const query = searched ?? sample;
  const matches = useMemo(() => (ready ? find(world, query) : []), [world, query, ready]);
  const [active, setActive] = useRowNav(matches.length > 1 ? matches.length : 0, (i) => setPickIndex(i));
  const order = matches[Math.min(pickIndex, matches.length - 1)] ?? null;
  const shop = order ? world.shops[order.shopId] : null;
  const payment = order ? Object.values(world.payments).find((p) => p.orderId === order.id) : undefined;
  const linked = tickets.find((t) => t.id === "T-2291");
  const shopTicket = order ? tickets.find((t) => t.shopId === order.shopId && t.status !== "RESOLVED") : null;

  const submit = () => {
    setSearched(value.trim());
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
          <Inp value={value} onChange={(e) => setTyped(e.target.value)} type="search" aria-label="Token with shop, customer phone, or UPI reference" title="Search (/)" style={{ height: "48px", gap: "8px" }} pre={<Icon name="search" size={18} />} />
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
          <div style={{ display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn out sm"
              onClick={() => {
                update((s) => ({ ...s, tickets: { ...s.tickets, "T-2291": { ...s.tickets["T-2291"], linkedOrder: order.id } } }));
                audit("Linked order to ticket", `#${order.token} at ${shop.name}, ${linked?.meta.ref ?? "T-20481"}`, "ticket");
                toast(`Order #${order.token} linked to ${linked?.meta.ref ?? "T-20481"}.`, { tone: "ok" });
                router.push("/admin/support/T-2291", { transitionTypes: ["nav-forward"] });
              }}
            >
              Link to ticket {linked?.meta.ref ?? "T-20481"}
            </button>
            <Link className="btn out sm" href={`/admin/support/${shopTicket?.id ?? "T-2291"}`} transitionTypes={["nav-forward"]}>Message the shop</Link>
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
  amount: number;
  state: { text: string; tone: string };
  open: string | null;
}

export function PaymentsBoard() {
  const router = useRouter();
  const world = useSnapshot().world;
  const admin = useAdmin();
  const ready = useReady();
  const now = useNow(30_000);
  const [view, setView] = useState(1);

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
        open: p.ref
      });
    }
    const late = Object.values(world.orders).filter((o) => o.pay === "PENDING" && o.status !== "CANCELLED" && now && now - o.createdAt > 15 * MIN);
    for (const o of late) out.push({ id: `late-${o.id}`, at: o.createdAt, shop: world.shops[o.shopId]?.name ?? o.shopId, event: `Waiting for a Received tap, order #${o.token}`, amount: o.total, state: { text: "Shop to confirm", tone: "wait" }, open: o.id });
    if (admin.base) for (const e of PAY_EVENTS) out.push({ id: e.id, at: admin.base - e.ago * MIN, shop: e.shop, event: e.event, amount: e.amount, state: e.state, open: null });
    out.sort((a, b) => b.at - a.at);
    const confirmed = Object.values(world.payments).filter((p) => p.status === "COMPLETED" && day && istDay(p.at) === day).length;
    const refunds = Object.values(world.payments).filter((p) => p.status === "REFUNDED" && day && istDay(p.at) === day).length + PAY_EVENTS.filter((e) => e.event.startsWith("Refund pending")).length;
    return { rows: out, kpi: { confirmed, late: late.length, webhooks: 3, refunds } };
  }, [world, admin.base, now]);

  const shown = (view === 1 ? rows.filter((r) => r.state.tone !== "ok") : rows).slice(0, 60);
  const open = (i: number) => {
    const r = shown[i];
    if (!r) return;
    if (r.open) router.push(`/admin/orders?q=${encodeURIComponent(r.open)}`, { transitionTypes: ["nav-forward"] });
    else if (r.state.text === "Ticket open") router.push("/admin/support", { transitionTypes: ["nav-forward"] });
    else toast(`${r.shop}: ${r.event}. Cashfree sends the details; the shop matches it in their app.`, { tone: "info" });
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
          style={{ display: "inline-flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "0px", fontSize: "15px" }}
          onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" }}
          offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
          items={[<Fragment key={0}>All</Fragment>, <Fragment key={1}>Needs a look</Fragment>]}
        />
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>Shop payments go from customers straight to each shop. We only see confirmations and Cashfree events, to help with tickets.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {[
          ["Confirmed today", kpi.confirmed],
          ["Waiting for a Received tap over 15 min", kpi.late],
          ["Webhook failures today", kpi.webhooks],
          ["Refunds in progress", kpi.refunds]
        ].map(([label, n]) => (
          <div key={label} className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>{label}</p>
            <p style={{ fontSize: "32px", lineHeight: "1.1" }}><Num value={ready && now ? (n as number) : null} /></p>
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
                  <td>{time(r.at)}</td>
                  <td>{r.shop}</td>
                  <td>{r.event}</td>
                  <td style={{ textAlign: "right" }}><b className="num" style={{ fontSize: "16px" }}>{inr(r.amount)}</b></td>
                  <td><span className={`chip ${r.state.tone}`}>{r.state.text}</span></td>
                </Row>
              ))}
            </Rows>
            {ready && !shown.length && <tr><td colSpan={5} className="muted">Nothing needs a look. New payments appear here as they land.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>Enter on a row opens the order in Orders lookup</p>
    </>
  );
}

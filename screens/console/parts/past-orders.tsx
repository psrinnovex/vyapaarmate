"use client";

import Link from "@/ui/link";
import { useMemo, useState } from "react";
import { Icon, Inp, Sheet, toast } from "@/ui/vm";
import { useSnapshot } from "@/features/sync/react";
import { count, inr, phone as phoneText, time } from "@/features/sync/format";
import { IST_OFFSET_MS, istDay, type World } from "@/features/sync/model";
import { syncMode } from "@/features/sync/runtime";
import { COUNTER_SHOP, Connecting, itemsText, shopOrders, useClock, useListKeys, useScrollHighlight } from "./live";

type Row = {
  id: string;
  orderId: string | null;
  token: number;
  at: number;
  day: string;
  customer: string;
  phone: string;
  items: string;
  type: "Pickup" | "Eat here" | "Delivery";
  method: "UPI" | "Online" | "Cash";
  payment: string;
  staff: string;
  ref: string;
  total: number;
  cancelled: boolean;
};

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAFF = ["Venkata", "Lakshmi", "Priya"];

/**
 * Earlier days' orders. The demo keeps only day totals for earlier days (World.history), so the
 * rows are rebuilt from them with a fixed seed: the same rows on every device and every visit.
 */
function earlierRows(world: World): Row[] {
  const items = Object.values(world.items).filter((i) => i.shopId === COUNTER_SHOP);
  const customers = Object.values(world.customers).filter((c) => c.shopId === COUNTER_SHOP);
  const shop = world.shops[COUNTER_SHOP];
  if (!items.length || !shop) return [];
  const rows: Row[] = [];
  for (const stat of world.history.filter((h) => h.shopId === COUNTER_SHOP)) {
    const rand = rng(Number(stat.day.replace(/-/g, "")));
    const dayStart = Date.parse(`${stat.day}T00:00:00Z`) - IST_OFFSET_MS;
    const times: number[] = [];
    stat.hours.forEach((n, h) => {
      for (let k = 0; k < n; k++) times.push(dayStart + h * 3_600_000 + Math.floor(rand() * 60) * 60_000);
    });
    times.sort((a, b) => a - b);
    times.forEach((at, n) => {
      const lines = new Map<string, number>();
      const kinds = 1 + Math.floor(rand() * 3);
      for (let l = 0; l < kinds; l++) {
        const item = items[Math.floor(rand() * items.length)];
        lines.set(item.id, (lines.get(item.id) ?? 0) + 1 + Math.floor(rand() * 2));
      }
      const list = [...lines.entries()].map(([id, qty]) => ({ name: world.items[id].name, qty, price: world.items[id].price }));
      const subtotal = list.reduce((s, l) => s + l.price * l.qty, 0);
      const total = subtotal + Math.round((subtotal * shop.gstBps) / 10000);
      const walkIn = rand() < 0.2;
      const c = customers[Math.floor(rand() * customers.length)];
      const cash = rand() < 0.15;
      const cancelled = rand() < 0.015;
      const by = STAFF[Math.floor(rand() * STAFF.length)];
      const auto = rand() < 0.35;
      rows.push({
        id: `h_${stat.day}_${n}`,
        orderId: null,
        token: 101 + n,
        at,
        day: stat.day,
        customer: walkIn ? "Walk-in" : c.name,
        phone: walkIn ? "" : c.phone,
        items: list.map((l) => `${l.name} ×${l.qty}`).join(", "),
        type: walkIn || rand() < 0.25 ? "Eat here" : "Pickup",
        method: cash ? "Cash" : "UPI",
        payment: cancelled ? (cash ? "Cash, returned" : "UPI, refunded") : cash ? "Cash" : auto ? "UPI, auto-confirmed" : `UPI, confirmed by ${by}`,
        staff: cash || auto ? "auto" : by,
        ref: cash ? "" : `DEMO${String(at).slice(-8)}`,
        total,
        cancelled
      });
    });
  }
  return rows;
}

/**
 * Orders the device holds, handed over or cancelled: today's in the demo (earlier days come from
 * earlierRows), every loaded day on a real shop. A real payment says how it was confirmed, never
 * by whom, as the payment doesn't record a person.
 */
function orderRows(world: World, day: string | null): Row[] {
  const real = syncMode() === "remote";
  return shopOrders(world, COUNTER_SHOP)
    .filter((o) => (o.status === "DELIVERED" || o.status === "CANCELLED") && (day === null || istDay(o.createdAt) === day))
    .map((o) => {
      const pay = Object.values(world.payments).find((p) => p.orderId === o.id);
      const cancelled = o.status === "CANCELLED";
      const method = o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "Online" : "Cash";
      const auto = method === "Online" || (method === "UPI" && (pay?.via === "gateway" || pay?.via === "alert"));
      const paid = real
        ? method === "Cash"
          ? "Cash"
          : method === "Online"
            ? "Online, confirmed automatically"
            : pay?.via === "gateway"
              ? "UPI, confirmed by the payment gateway"
              : pay?.via === "alert"
                ? "UPI, matched to a payment alert"
                : "UPI, confirmed at the shop"
        : method === "UPI"
          ? "UPI, auto-confirmed"
          : method === "Online"
            ? "Online, confirmed automatically"
            : "Cash, confirmed by Venkata";
      return {
        id: o.id,
        orderId: o.id,
        token: o.token,
        at: o.createdAt,
        day: istDay(o.createdAt),
        customer: o.customer,
        phone: o.phone,
        items: itemsText(o),
        type: o.type === "DINE_IN" ? "Eat here" : o.type === "DELIVERY" ? "Delivery" : "Pickup",
        method,
        payment: cancelled ? (o.pay === "REFUNDED" ? `${method}, refunded` : "Not paid") : o.pay === "COMPLETED" ? paid : "Not paid",
        staff: real ? (auto ? "auto" : "shop") : method === "Cash" ? "Venkata" : "auto",
        ref: pay?.ref ?? "",
        total: o.total,
        cancelled
      } satisfies Row;
    });
}

const when = (at: number) => `${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(at)}, ${time(at)}`;
const dayShort = (day: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(Date.parse(`${day}T12:00:00Z`) - IST_OFFSET_MS);

const PAGE = 20;

function Pick({ label, value, options, onChange }: { label: string; value: number; options: string[]; onChange: (i: number) => void }) {
  return (
    <label className={`chip live-pick${value ? " ink" : ""}`} title={label}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((o, i) => (
          <option key={o} value={i}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PastOrders() {
  const { world, ready } = useSnapshot();
  const now = useClock(30_000);
  const real = syncMode() === "remote";
  // A real shop lists its real orders; only the demo rebuilds earlier days from day totals.
  const earlier = useMemo(() => (real ? [] : earlierRows(world)), [world, real]);
  const all = useMemo(() => [...orderRows(world, real ? null : istDay(now)), ...earlier].sort((a, b) => b.at - a.at), [world, now, earlier, real]);
  const days = useMemo(() => [...new Set(all.map((r) => r.day))].sort(), [all]);
  const [q, setQ] = useState("");
  const [range, setRange] = useState(0);
  const [type, setType] = useState(0);
  const [pay, setPay] = useState(0);
  const [staff, setStaff] = useState(0);
  const [page, setPage] = useState(0);
  const [hlId, setHlId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  const today = now ? istDay(now) : "";
  const yesterday = now ? istDay(now - 86_400_000) : "";
  const rangeLabel = days.length ? (dayShort(days[0]).split(" ")[1] === dayShort(days[days.length - 1]).split(" ")[1] ? `${dayShort(days[0]).split(" ")[0]} to ${dayShort(days[days.length - 1])}` : `${dayShort(days[0])} to ${dayShort(days[days.length - 1])}`) : "All days";
  const ranges = [rangeLabel, "Today", "Yesterday", "Last 3 days"];
  const types = ["All types", "Pickup", "Eat here"];
  const pays = ["All payments", "UPI", "Cash", "Refunded"];
  const confirmers = real ? ["shop"] : STAFF;
  const staffs = ["Staff: anyone", ...confirmers.map((s) => (real ? "Confirmed at the shop" : `Staff: ${s}`)), "Auto-confirmed"];

  const s = q.trim().toLowerCase().replace(/^#/, "");
  const rows = all.filter((r) => {
    if (range === 1 && r.day !== today) return false;
    if (range === 2 && r.day !== yesterday) return false;
    if (range === 3 && !days.slice(-3).includes(r.day)) return false;
    if (type && r.type !== types[type]) return false;
    if (pay === 1 && r.method === "Cash") return false; // UPI to the shop, or paid online
    if (pay === 2 && r.method !== "Cash") return false;
    if (pay === 3 && !r.cancelled) return false;
    if (staff && (staff === staffs.length - 1 ? r.staff !== "auto" : r.staff !== confirmers[staff - 1])) return false;
    if (!s) return true;
    return String(r.token) === s || r.customer.toLowerCase().includes(s) || (r.phone && r.phone.includes(s.replace(/\D/g, "") || "~")) || r.ref.toLowerCase().includes(s);
  });
  const done = rows.filter((r) => !r.cancelled);
  const sales = done.reduce((t, r) => t + r.total, 0);
  const cancelled = rows.length - done.length;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE, at * PAGE + PAGE);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };

  const hl = shown.find((r) => r.id === hlId) ?? null;
  useScrollHighlight(hl?.id ?? null);
  useListKeys({
    count: shown.length,
    enabled: !detail,
    onMove: (d) => {
      const i = hl ? shown.indexOf(hl) : -1;
      const next = shown[Math.max(0, Math.min(shown.length - 1, i < 0 ? 0 : i + d))];
      if (next) setHlId(next.id);
    },
    onOpen: () => hl && setDetail(hl)
  });

  const exportCsv = () => {
    const head = ["Token", "Date", "Time", "Customer", "Phone", "Items", "Type", "Payment", "UPI ref", "Total (Rs)", "Status"];
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = rows.map((r) => [String(r.token), r.day, time(r.at), r.customer, r.phone, r.items, r.type, r.payment, r.ref, (r.total / 100).toFixed(2), r.cancelled ? "Cancelled" : "Handed over"].map(esc).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sri-sai-tiffins-orders-${days[0] ?? "all"}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`${count(rows.length)} orders exported`, { tone: "ok" });
  };

  return (
    <>
      <div data-head>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
          <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
            Past orders
          </h1>
          {real && (
            <span className="muted" style={{ fontSize: "14px" }}>
              The last 14 days, Reports has every day&apos;s totals
            </span>
          )}
          <Inp
            type="search"
            placeholder="Token, name, phone or UPI ref"
            aria-label="Search past orders by token, name, phone or UPI reference"
            title="Search (/)"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
            className="live-full"
            style={{ width: "280px", gap: "8px", background: "#f2f4f0", borderColor: "#f2f4f0" }}
            pre={<Icon name="search" size={18} />}
          />
          <button type="button" className="btn out sm" onClick={exportCsv}>
            <Icon name="download" size={18} />
            Export CSV
          </button>
        </div>
        <div role="group" aria-label="Filters" style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
          <label className="chip ink live-pick" title="Days">
            <span className="sr-only">Days</span>
            <select value={range} onChange={(e) => reset(setRange)(Number(e.target.value))}>
              {ranges.map((o, i) => (
                <option key={o} value={i}>
                  {o}
                </option>
              ))}
            </select>
          </label>
          <Pick label="Order type" value={type} options={types} onChange={reset(setType)} />
          <Pick label="Payment" value={pay} options={pays} onChange={reset(setPay)} />
          <Pick label="Who confirmed the payment" value={staff} options={staffs} onChange={reset(setStaff)} />
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        {[
          ["Orders", count(rows.length)],
          ["Sales", inr(sales)],
          ["Average order", inr(done.length ? Math.round(sales / done.length) : 0)]
        ].map(([k, v]) => (
          <div key={k} className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>
              {k}
            </p>
            <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
              {v}
            </p>
          </div>
        ))}
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Cancelled
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            {count(cancelled)}
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
            {rows.length ? ((cancelled / rows.length) * 100).toFixed(1) : "0.0"}%
          </p>
        </div>
      </div>
      {!ready ? (
        <Connecting />
      ) : (
        <div className="live-scroll" style={{ marginTop: "14px" }}>
          <table className="tbl" style={{ minWidth: "980px" }}>
            <thead>
              <tr>
                <th>Token</th>
                <th>When</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Type</th>
                <th>Payment</th>
                <th style={{ textAlign: "right" }}>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} data-hl-id={r.id} className={`live-open${hlId === r.id ? " live-hl" : ""}`} onClick={(e) => !(e.target as HTMLElement).closest("a, button") && setDetail(r)}>
                  <td>
                    <b className="num" style={{ fontSize: "17px" }}>
                      #{r.token}
                    </b>
                  </td>
                  <td>{when(r.at)}</td>
                  <td>{r.customer}</td>
                  <td>{r.items}</td>
                  <td>{r.type}</td>
                  <td>{r.payment}</td>
                  <td style={{ textAlign: "right" }}>
                    <b className="num" style={{ fontSize: "16px" }}>
                      {inr(r.total)}
                    </b>
                  </td>
                  <td>{r.cancelled ? <span className="chip bad">Cancelled</span> : <span className="chip ok">Handed over</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="muted" style={{ padding: "16px 12px" }}>
              No orders match. Clear the search or choose other filters.
            </p>
          )}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: "12px" }}>
        <p className="muted" style={{ fontSize: "14px", flex: 1 }}>
          Showing {rows.length ? `${count(at * PAGE + 1)} to ${count(at * PAGE + shown.length)}` : "0"} of {count(rows.length)}. Export includes items, payments, GST and who confirmed each payment.
        </p>
        <button type="button" className="btn out sm" aria-disabled={at === 0} onClick={() => setPage(at - 1)}>
          Previous
        </button>
        <span className="num" style={{ fontSize: 16 }} aria-live="polite">
          Page {at + 1} of {pages}
        </span>
        <button type="button" className="btn out sm" aria-disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>
          Next
        </button>
      </div>
      <Sheet open={!!detail} onClose={() => setDetail(null)} label={detail ? `Order #${detail.token}` : "Order"} dialog>
        {detail && (
          <>
            <p className="d" style={{ fontSize: 26 }}>
              Order #{detail.token}
            </p>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
              {when(detail.at)}, {detail.type}
            </p>
            <div style={{ marginTop: 12, display: "grid", gap: 6, fontSize: 15 }}>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="muted">Customer</span>
                <span style={{ textAlign: "right" }}>
                  {detail.customer}
                  {detail.phone ? `, ${phoneText(detail.phone)}` : ""}
                </span>
              </p>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="muted">Items</span>
                <span style={{ textAlign: "right" }}>{detail.items}</span>
              </p>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="muted">Payment</span>
                <span style={{ textAlign: "right" }}>
                  {detail.payment}
                  {detail.ref ? ` (${detail.ref})` : ""}
                </span>
              </p>
              <p style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="muted">Total with GST</span>
                <b className="num" style={{ fontSize: 18 }}>
                  {inr(detail.total)}
                </b>
              </p>
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
              {detail.orderId && (
                <Link className="btn ink" href={`/console/orders/${detail.orderId}`} transitionTypes={["nav-forward"]}>
                  Open order #{detail.token}
                </Link>
              )}
              <button type="button" className="btn out" data-autofocus onClick={() => setDetail(null)}>
                Close
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

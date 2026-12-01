"use client";

import "@/screens/join/parts/forms.css";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SyncProvider, useNow, useWorld } from "@/features/sync/react";
import { ownerKey } from "@/features/sync/runtime";
import { DEMO_OWNER_SHOP } from "@/features/sync/seed";
import { istDay, istHour, type World } from "@/features/sync/model";
import { ConsoleMain, CountUp, Icon, Seg, toast } from "@/ui/vm";
import { inr } from "@/screens/join/parts/checks";
import { SEG_STYLE } from "@/screens/join/parts/form";
import { csv, download } from "@/screens/join/parts/pdf";

/** Adds "drawn" once the chart scrolls into view, so bars rise once (not on every re-render). */
export function useDrawOnView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = window.setTimeout(() => setDrawn(true), 0);
      return () => window.clearTimeout(t);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setDrawn(true);
        io.disconnect();
      }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, drawn] as const;
}

/** One bar: the mark is the hit target; hover or focus shows its value. */
export function Bar({ height, color, label, tip, i, top }: { height: number; color: string; label: string; tip: ReactNode; i: number; top?: ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <div
      className="mark-hit"
      tabIndex={0}
      aria-label={label}
      onPointerEnter={() => setShow(true)}
      onPointerLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      style={{ flex: "1", minWidth: 0, display: "grid", gap: "6px", justifyItems: "center", alignContent: "end", height: "100%", position: "relative" }}
    >
      {top}
      <span data-bar style={{ width: "100%", height: `${Math.max(2, height)}px`, borderRadius: "6px 6px 0 0", background: color, ["--i" as string]: i }}></span>
      {show && (
        <span className="mark-tip" role="tooltip" style={{ bottom: `${Math.max(2, height) + 8}px` }}>
          {tip}
        </span>
      )}
    </div>
  );
}

type Period = 0 | 1 | 2;
interface Point {
  key: string;
  label: string;
  sales: number;
  orders: number;
  hours: number[];
}

/** A steady pseudo-random number for a day, so derived days look the same on every visit. */
const wobble = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((h >>> 0) % 1000) / 1000;
};

function series(world: World, period: Period, now: number) {
  const hist = world.history.filter((d) => d.shopId === DEMO_OWNER_SHOP);
  const today = Object.values(world.orders).filter((o) => o.shopId === DEMO_OWNER_SHOP && o.status !== "CANCELLED" && now && istDay(o.createdAt) === istDay(now));
  const wk = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
  const days: Point[] = hist.map((d) => ({ key: d.day, label: wk.format(new Date(`${d.day}T12:00:00+05:30`)), sales: d.sales, orders: d.orders, hours: d.hours }));
  if (period === 0) {
    const hours = Array.from({ length: 16 }, (_, k) => k + 6);
    const pts = hours.map((h) => {
      const os = today.filter((o) => istHour(o.createdAt) === h);
      return { key: String(h), label: h === 12 ? "12" : String(h > 12 ? h - 12 : h), sales: os.reduce((s, o) => s + o.total, 0), orders: os.length, hours: [] };
    });
    const prev = days[days.length - 1];
    return { pts, prev: prev ? { sales: prev.sales, orders: prev.orders } : null, todayOrders: today, hours: Array.from({ length: 24 }, (_, h) => today.filter((o) => istHour(o.createdAt) === h).length) };
  }
  const avgSales = days.reduce((s, d) => s + d.sales, 0) / Math.max(1, days.length);
  const avgOrders = days.reduce((s, d) => s + d.orders, 0) / Math.max(1, days.length);
  const derive = (offset: number): Point => {
    const at = now - offset * 86_400_000;
    const key = istDay(at);
    const weekend = [0, 6].includes(new Date(at + 330 * 60_000).getUTCDay());
    const f = (weekend ? 1.25 : 0.95) * (0.88 + wobble(key) * 0.24);
    return { key, label: String(new Date(at + 330 * 60_000).getUTCDate()), sales: Math.round((avgSales * f) / 100) * 100, orders: Math.round(avgOrders * f), hours: days[0]?.hours.map((v) => Math.round(v * f)) ?? [] };
  };
  if (period === 1) {
    const prevWeek = Array.from({ length: 7 }, (_, k) => derive(14 - k));
    return { pts: days, prev: { sales: prevWeek.reduce((s, d) => s + d.sales, 0), orders: prevWeek.reduce((s, d) => s + d.orders, 0) }, todayOrders: today, hours: sumHours(days) };
  }
  const month = [...Array.from({ length: 23 }, (_, k) => derive(30 - k)), ...days.map((d) => ({ ...d, label: d.key.slice(8).replace(/^0/, "") }))];
  const prevMonth = Array.from({ length: 30 }, (_, k) => derive(60 - k));
  return { pts: month, prev: { sales: prevMonth.reduce((s, d) => s + d.sales, 0), orders: prevMonth.reduce((s, d) => s + d.orders, 0) }, todayOrders: today, hours: sumHours(month) };
}

function sumHours(pts: Point[]) {
  return Array.from({ length: 24 }, (_, h) => pts.reduce((s, p) => s + (p.hours[h] ?? 0), 0));
}

function ReportsInner() {
  const world = useWorld();
  const now = useNow(60_000);
  const [period, setPeriod] = useState<Period>(1);
  const data = useMemo(() => series(world, period, now), [world, period, now]);
  const [chartRef, drawn] = useDrawOnView<HTMLDivElement>();
  const [heatRef, heatDrawn] = useDrawOnView<HTMLDivElement>();
  const [payRef, payDrawn] = useDrawOnView<HTMLDivElement>();

  const sales = data.pts.reduce((s, p) => s + p.sales, 0);
  const orders = data.pts.reduce((s, p) => s + p.orders, 0);
  const avg = orders ? Math.round(sales / orders) : 0;
  const delta = data.prev ? sales - data.prev.sales : 0;
  const customers = Object.values(world.customers).filter((c) => c.shopId === DEMO_OWNER_SHOP);
  const repeat = customers.length ? Math.round((customers.filter((c) => c.orders > 1).length / customers.length) * 100) : 0;
  const max = Math.max(1, ...data.pts.map((p) => p.sales));
  const best = data.pts.reduce((b, p, i) => (p.sales > (data.pts[b]?.sales ?? -1) ? i : b), 0);
  const dense = data.pts.length > 10;
  const word = ["today", "this week", "this month"][period];
  const prevWord = ["yesterday", "last week", "last month"][period];

  // Top items: today's real mix, scaled to the period's orders for week and month.
  const mix = new Map<string, { qty: number; amount: number }>();
  for (const o of data.todayOrders) for (const l of o.lines) {
    const m = mix.get(l.name) ?? { qty: 0, amount: 0 };
    m.qty += l.qty;
    m.amount += l.qty * l.price;
    mix.set(l.name, m);
  }
  const scale = period === 0 ? 1 : orders / Math.max(1, data.todayOrders.length);
  const top = [...mix.entries()].map(([name, m]) => ({ name, qty: Math.round(m.qty * scale), amount: Math.round((m.amount * scale) / 100) * 100 })).sort((a, b) => b.amount - a.amount).slice(0, 4);

  const pays = Object.values(world.payments).filter((p) => p.shopId === DEMO_OWNER_SHOP && p.status === "COMPLETED");
  const upi = pays.filter((p) => p.method === "UPI").length;
  const upiPct = pays.length ? Math.round((upi / pays.length) * 100) : 0;
  const parts = [
    { name: "UPI", pct: upiPct, color: "#000" },
    { name: "Cash", pct: pays.length ? 100 - upiPct : 0, color: "#1ec926" }
  ].filter((p) => p.pct > 0);

  const hours = data.hours.slice(6, 22);
  const hMax = Math.max(1, ...hours);
  const hourLabel = (h: number) => `${h === 12 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;

  const exportCsv = () => {
    download(csv([[period === 0 ? "Hour" : "Day", "Orders", "Sales (₹)"], ...data.pts.map((p) => [period === 0 ? hourLabel(Number(p.key)) : p.key, p.orders, p.sales / 100])]), `sri-sai-tiffins-report-${["day", "week", "month"][period]}.csv`);
    toast("Report exported as CSV", { tone: "ok" });
  };

  return (
    <ConsoleMain style={{ padding: "20px 24px 32px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Reports
        </h1>
        <button className="btn out sm" type="button" onClick={exportCsv}>
          <Icon name="download" size={18} />
          Export
        </button>
      </div>
      <Seg
        label="Period"
        index={period}
        onChange={(i) => setPeriod(i as Period)}
        style={{ ...SEG_STYLE.wrap, display: "inline-flex", marginTop: "10px" }}
        onStyle={SEG_STYLE.on}
        offStyle={SEG_STYLE.off}
        items={[<Fragment key={0}>Day</Fragment>, <Fragment key={1}>Week</Fragment>, <Fragment key={2}>Month</Fragment>]}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px" }}>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Sales {word}
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp key={`s${period}${sales}`} to={sales / 100} prefix="₹" />
          </p>
          {data.prev && (
            <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
              {delta >= 0 ? "up" : "down"} {inr(Math.abs(delta))} on {prevWord}
              {period === 0 ? " (so far)" : ""}
            </p>
          )}
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Orders
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp key={`o${period}${orders}`} to={orders} />
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Average order
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp key={`a${period}${avg}`} to={avg / 100} prefix="₹" decimals={2} />
          </p>
        </div>
        <div className="panel" style={{ flex: "1 1 170px", padding: "14px" }}>
          <p className="muted" style={{ fontSize: "13px" }}>
            Repeat customers
          </p>
          <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
            <CountUp to={repeat} suffix="%" />
          </p>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 400px", minWidth: "0" }}>
          <h2 className="d" style={{ fontSize: "22px" }}>
            Sales by {period === 0 ? "hour" : "day"}
          </h2>
          <div ref={chartRef} key={period} className={`bars-draw${drawn ? " drawn" : ""}`} style={{ display: "flex", alignItems: "flex-end", gap: dense ? "3px" : "14px", height: "200px", marginTop: "14px", paddingBottom: "6px", borderBottom: "1px solid #dfe3dc" }} role="img" aria-label={`Sales by ${period === 0 ? "hour" : "day"}, ${word}. Highest ${inr(data.pts[best]?.sales ?? 0)}.`}>
            {data.pts.map((p, i) => (
              <Bar
                key={p.key}
                i={i}
                height={Math.round((p.sales / max) * 150)}
                color={i === best && p.sales > 0 ? "#1ec926" : "#000"}
                label={`${period === 0 ? hourLabel(Number(p.key)) : p.key}: ${inr(p.sales)}, ${p.orders} orders`}
                tip={
                  <>
                    <b>{inr(p.sales)}</b> {p.orders} orders
                  </>
                }
                top={
                  !dense ? (
                    <span className="num" style={{ fontSize: "14px", whiteSpace: "nowrap" }}>
                      {inr(p.sales)}
                    </span>
                  ) : undefined
                }
              />
            ))}
          </div>
          <div style={{ display: "flex", gap: dense ? "3px" : "14px", marginTop: "6px" }} aria-hidden>
            {data.pts.map((p, i) => (
              <span key={p.key} style={{ flex: "1", minWidth: 0, textAlign: "center", fontSize: "13px" }} className="muted">
                {dense ? (i % (period === 0 ? 2 : 5) === 0 ? p.label : "") : p.label}
              </span>
            ))}
          </div>
          <table className="sr-only">
            <caption>Sales by {period === 0 ? "hour" : "day"}</caption>
            <tbody>
              {data.pts.map((p) => (
                <tr key={p.key}>
                  <th>{p.key}</th>
                  <td>{inr(p.sales)}</td>
                  <td>{p.orders} orders</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2 className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
            Busy hours
          </h2>
          <div ref={heatRef} className={`cells-draw${heatDrawn ? " drawn" : ""}`} style={{ display: "grid", gridTemplateColumns: "repeat(16, 1fr)", gap: "3px", marginTop: "10px" }}>
            {hours.map((v, k) => (
              <span key={k} data-cell tabIndex={0} title={`${hourLabel(k + 6)}: ${v} orders`} aria-label={`${hourLabel(k + 6)}: ${v} orders`} style={{ height: "34px", borderRadius: "4px", background: `rgba(6,112,42,${(0.1 + (v / hMax) * 0.85).toFixed(2)})`, ["--i" as string]: k }}></span>
            ))}
          </div>
          <p className="muted" style={{ fontSize: "12px", display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
            <span>6 am</span>
            <span>2 pm</span>
            <span>10 pm</span>
          </p>
        </section>
        <section style={{ flex: "1 1 400px", minWidth: "0" }}>
          <h2 className="d" style={{ fontSize: "22px" }}>
            Top items
          </h2>
          <div style={{ marginTop: "6px" }}>
            {top.length ? (
              top.map((t, i) => (
                <div key={t.name} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < top.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    {t.name}
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {period === 0 ? "" : "about "}
                      {t.qty} sold
                    </span>
                  </span>
                  <b className="num" style={{ fontSize: "16px" }}>
                    {inr(t.amount)}
                  </b>
                </div>
              ))
            ) : (
              <p className="muted" style={{ padding: "12px 0" }}>
                Loading the demo orders…
              </p>
            )}
          </div>
          <h2 className="d" style={{ fontSize: "22px", marginTop: "20px" }}>
            How people paid
          </h2>
          <div ref={payRef} className={`hbar-draw${payDrawn ? " drawn" : ""}`} style={{ display: "flex", gap: "2px", height: "14px", borderRadius: "7px", overflow: "hidden", marginTop: "10px" }} role="img" aria-label={parts.map((p) => `${p.name} ${p.pct}%`).join(", ")}>
            {parts.map((p) => (
              <span key={p.name} data-bar style={{ width: `${p.pct}%`, background: p.color }}></span>
            ))}
          </div>
          <p style={{ display: "flex", gap: "16px", fontSize: "14px", marginTop: "8px" }}>
            {parts.map((p) => (
              <span key={p.name} style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                <span aria-hidden style={{ width: "10px", height: "10px", borderRadius: "2px", background: p.color }} />
                {p.name} {p.pct}%
              </span>
            ))}
          </p>
          <p className="muted" style={{ fontSize: "13px", marginTop: "6px" }}>
            Payments received today. Week and month totals include earlier days from the demo history.
          </p>
        </section>
      </div>
    </ConsoleMain>
  );
}

/** B36: reports drawn from the demo orders and the last seven days. */
export function ReportsScreen() {
  return (
    <SyncProvider device={ownerKey()}>
      <ReportsInner />
    </SyncProvider>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon, Inp, PhoneScreen, toast } from "@/ui/vm";
import { inr, time } from "@/features/sync/format";
import { istHour } from "@/features/sync/model";
import { setLocal, useLocal } from "./shop-ops-store";
import { Count, OwnerSync, Wash, paidToday, stamp, toPaise, useShopData } from "./shop-ops";

export function CloseDayLive() {
  return (
    <OwnerSync>
      <CloseDay />
    </OwnerSync>
  );
}

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" });
const FIRST_HOUR = 6;
const HOURS = 16;
const h12 = (h: number) => `${h % 12 || 12}${h < 12 ? " am" : " pm"}`;

function CloseDay() {
  const data = useShopData();
  const local = useLocal();
  const router = useRouter();
  const [upi, setUpi] = useState<"yes" | "no" | null>(null);
  const [cash, setCash] = useState("");
  const [tried, setTried] = useState(false);

  const s = useMemo(() => {
    const paid = paidToday(data.payments, data.today);
    const total = paid.reduce((a, p) => a + p.amount, 0);
    const upiTotal = paid.filter((p) => p.method === "UPI").reduce((a, p) => a + p.amount, 0);
    const kept = data.todays.filter((o) => o.status !== "CANCELLED");
    const hours = Array.from({ length: HOURS }, (_, i) => kept.filter((o) => istHour(o.createdAt) === FIRST_HOUR + i).length);
    const max = Math.max(0, ...hours);
    const busy = hours.map((n, i) => (max && n >= max * 0.75 ? i : -1)).filter((i) => i >= 0);
    const counts = new Map<string, number>();
    for (const o of kept) for (const l of o.lines) counts.set(l.name, (counts.get(l.name) ?? 0) + l.qty);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const soldOut = data.items.filter((i) => !i.available || i.stock === 0).map((i) => i.name);
    const history = data.world.history.filter((d) => d.shopId === data.shop?.id).slice(-7);
    const soldOutDays = history.filter((d) => d.soldOutAt).length;
    const tracked = [...data.items].filter((i) => i.stock !== null).sort((a, b) => b.sold - a.sold)[0];
    return { total, upiTotal, cash: total - upiTotal, orders: kept.length, hours, max, busy, top, soldOut, soldOutDays, days: history.length, tipItem: tracked?.name ?? top?.[0] };
  }, [data]);

  const counted = toPaise(cash);
  const cashErr = cash.trim() === "" ? "Count the cash and type the amount." : counted === null ? "Type the amount in rupees, like 3550." : "";
  const upiErr = upi === null ? "Check your bank app and answer this first." : "";
  const closedToday = local.closed?.day === data.today ? local.closed : null;
  const busyFrom = s.busy.length ? FIRST_HOUR + s.busy[0] : null;
  const busyTo = s.busy.length ? FIRST_HOUR + s.busy[s.busy.length - 1] + 1 : null;

  const close = () => {
    setTried(true);
    if (upiErr) return document.getElementById("upi-yes")?.focus();
    if (cashErr) return document.getElementById("cash-count")?.focus();
    setLocal(() => ({ closed: { day: data.today, at: stamp() } }));
    toast("Day closed. Your report is ready to share.", { tone: "ok" });
    router.push("/console/reports", { transitionTypes: ["nav-forward"] });
  };

  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <button className="btn ink lg" type="button" onClick={close} disabled={!data.ready}>
          Close the day and share report
        </button>
      }
    >
      <div className="ops">
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Link
            aria-label="Back"
            style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
            href="/console/money"
            transitionTypes={["nav-back"]}
          >
            <Icon name="back" />
          </Link>
          <h1 className="d" style={{ fontSize: "26px" }}>
            Close the day
          </h1>
        </div>
        <p className="muted" style={{ fontSize: "14px" }}>
          {data.now ? `${longDay.format(data.now).replace(",", "")}, ${time(data.now)}` : " "}
          {closedToday ? `. Closed once at ${time(closedToday.at)}; closing again updates the report.` : ""}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "12px" }}>
          <div className="panel" style={{ padding: "10px 12px" }}>
            <p className="muted" style={{ fontSize: "12px" }}>
              Money in
            </p>
            <Count value={data.ready ? s.total : undefined} from={0} ms={900} format={inr} className="num" style={{ display: "block", fontSize: "28px", lineHeight: "1.1", minHeight: 31 }} />
          </div>
          <div className="panel" style={{ padding: "10px 12px" }}>
            <p className="muted" style={{ fontSize: "12px" }}>
              Orders
            </p>
            <Count value={data.ready ? s.orders : undefined} from={0} ms={900} format={(n) => String(Math.round(n))} className="num" style={{ display: "block", fontSize: "28px", lineHeight: "1.1", minHeight: 31 }} />
          </div>
        </div>
        <p style={{ fontWeight: "700", marginTop: "16px" }}>1. Check UPI against your bank</p>
        <div className="card" style={{ padding: "12px 14px", marginTop: "6px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 160px", fontSize: "14px" }}>
            Does your bank app show{" "}
            <b className="num" style={{ fontSize: "17px" }}>
              {inr(s.upiTotal)}
            </b>{" "}
            by UPI today?
          </span>
          {upi === "yes" ? (
            <Wash value={upi}>
              <span className="chip ok">
                <Icon name="check" size={14} />
                Matched
              </span>
            </Wash>
          ) : (
            <>
              <button className="btn out sm" type="button" aria-pressed={upi === "no"} onClick={() => setUpi("no")}>
                No
              </button>
              <button className="btn signal sm" type="button" id="upi-yes" onClick={() => setUpi("yes")}>
                Yes
              </button>
            </>
          )}
        </div>
        {upi === "no" && (
          <p style={{ fontSize: "14px", marginTop: "6px" }}>
            Find what&apos;s missing in{" "}
            <Link href="/console/money/check" transitionTypes={["nav-forward"]} style={{ fontWeight: 600 }}>
              Payments to check
            </Link>
            , then come back. Or tap Yes once it matches.
          </p>
        )}
        {tried && upiErr && (
          <p className="field-error" role="alert" style={{ marginTop: 6 }}>
            {upiErr}
          </p>
        )}
        <p style={{ fontWeight: "700", marginTop: "14px" }}>2. Count the cash</p>
        <label className="lbl" style={{ marginTop: "6px", fontWeight: "400" }}>
          Cash in the drawer
          <Inp
            id="cash-count"
            value={cash}
            onChange={(e) => setCash(e.target.value)}
            onBlur={() => cash && setTried(true)}
            inputMode="decimal"
            placeholder={`₹${(s.cash / 100).toLocaleString("en-IN")} expected`}
            invalid={tried && !!cashErr}
            aria-describedby="cash-hint"
            style={{ fontSize: "20px" }}
            className="num"
          />
          {tried && cashErr ? (
            <p className="field-error" role="alert" id="cash-hint">
              {cashErr}
            </p>
          ) : counted === null ? (
            <span className="hint" id="cash-hint">
              The app expects {inr(s.cash)} from cash orders today.
            </span>
          ) : counted === s.cash ? (
            <span className="hint leaf" id="cash-hint" style={{ fontWeight: "600" }}>
              Matches the {inr(s.cash)} the app expected
            </span>
          ) : (
            <span className="hint" id="cash-hint" style={{ fontWeight: "600", color: "#c21f1f" }}>
              {inr(Math.abs(counted - s.cash))} {counted < s.cash ? "short of" : "more than"} the {inr(s.cash)} the app expected
            </span>
          )}
        </label>
        <p style={{ fontWeight: "700", marginTop: "14px" }}>3. What happened today</p>
        <div
          role="img"
          style={{ display: "flex", height: "64px", alignItems: "flex-end", gap: "3px", marginTop: "8px" }}
          aria-label={`Orders by hour${busyFrom !== null ? `, busiest ${h12(busyFrom).replace(/ (am|pm)/, "")} to ${h12(busyTo as number)}` : ""}`}
        >
          {s.hours.map((n, i) => (
            <span
              key={i}
              className="ops-bar"
              title={`${h12(FIRST_HOUR + i)}: ${n} ${n === 1 ? "order" : "orders"}`}
              style={{ flex: "1", height: `${s.max ? Math.max(6, (n / s.max) * 100) : 6}%`, background: s.busy.includes(i) ? "#000" : "#c4cbc1", borderRadius: "3px 3px 0 0", animationDelay: `${i * 30}ms` }}
            />
          ))}
        </div>
        <p style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginTop: "4px" }} className="muted">
          <span>6 am</span>
          <span>{busyFrom !== null ? `Busiest ${h12(busyFrom).replace(/ (am|pm)/, "")} to ${h12(busyTo as number)}` : "No orders yet"}</span>
          <span>10 pm</span>
        </p>
        <p style={{ fontSize: "14px", marginTop: "8px" }}>
          {s.top ? (
            <>
              Top seller <b>{s.top[0]}</b>, {s.top[1]}.{" "}
            </>
          ) : null}
          {s.soldOut.length ? (
            <>
              Sold out: <b>{s.soldOut.join(", ")}</b>.
            </>
          ) : (
            "Nothing sold out."
          )}
        </p>
        <div className="slip" style={{ padding: "12px 14px", marginTop: "10px", marginBottom: 12 }}>
          <p className="leaf" style={{ fontSize: "13px", fontWeight: "700" }}>
            Tip for tomorrow
          </p>
          <p style={{ fontSize: "14px", marginTop: "2px" }}>
            {s.soldOutDays && s.tipItem
              ? `${s.tipItem} sold out before noon on ${s.soldOutDays} of the last ${s.days} days. Plan about 20 more.`
              : "Sales were steady this week. Plan the same stock as today."}
          </p>
        </div>
      </div>
    </PhoneScreen>
  );
}

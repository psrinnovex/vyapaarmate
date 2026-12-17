"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { backtest, chartHours, dayCompare, forecastDay, hourly, prepPlan, readyBy, rush, rushWords } from "@/features/mitra/engine";
import { hourWord, longDate, moneyRange, oneLine, plural, rangeWords, WEEKDAYS } from "@/features/mitra/words";
import { istDay } from "@/features/sync/model";
import { Connecting } from "./live";
import { FoodDot, GrowList, HourBars, mitraBoard, useGrowPlan, useKindBoard, useMitraLive } from "./mitra-live";

/**
 * AI1 Today's plan: today's orders forecast (a range from the shop's own earlier days), what to
 * make ready and how much, the busiest hours, and how often the range held. The same engine and
 * numbers as the phone's. Clinics and salons open their own boards.
 */
function ScreenAi1Today() {
  const { ready, shop, now, scope, days } = useMitraLive();
  useKindBoard(shop?.kind, "food");
  const today = now ? istDay(now) : "";
  const plan = useMemo(() => {
    if (!scope || !today) return null;
    const forecast = forecastDay(days, today);
    const avg = hourly(days, forecast?.weekday);
    const checks = backtest(days, 28);
    const same = checks.filter((c) => c.weekday === forecast?.weekday);
    const tested = same.length >= 2 ? same.slice(-4) : checks.slice(-7);
    return { forecast, compare: dayCompare(days, today), items: prepPlan(scope, days, forecast), avg, hours: chartHours(avg), r: rush(avg), tested, sameDay: same.length >= 2 };
  }, [scope, days, today]);
  const grow = useGrowPlan(scope, days);

  const dock = (
    <div data-console-dock style={{ display: "grid", gap: "8px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <Link className="btn signal lg" style={{ width: "100%" }} href="/console/menu" transitionTypes={["nav-forward"]}>
          Set today&apos;s stock
        </Link>
        <Link className="btn ink lg" style={{ width: "100%" }} href="/console/mitra/ask" transitionTypes={["nav-forward"]}>
          <Icon name="mic" size={18} />
          Ask
        </Link>
      </div>
    </div>
  );

  return (
    <PhoneScreen area="console" pad="48px 16px 0" bottom={dock}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
        <span className="chip">From your own orders</span>
      </div>
      {!ready || !plan ? (
        <Connecting />
      ) : (
        <>
          <p className="muted" style={{ fontSize: "13px", marginTop: "6px" }}>
            {longDate(today)}
          </p>
          {grow && grow.stage !== "growing" && <GrowList plan={grow} style={{ marginTop: "12px" }} />}
          <div className="night" style={{ borderRadius: "16px", padding: "14px 16px", marginTop: "12px" }}>
            <p style={{ fontSize: "13px", color: "#a6ada3" }}>Forecast for today</p>
            {plan.forecast ? (
              <>
                <p style={{ marginTop: "2px" }}>
                  <span className="num" style={{ fontSize: "34px", color: "#1ec926" }}>
                    {rangeWords(plan.forecast)}
                  </span>{" "}
                  <span style={{ fontSize: "15px" }}>orders</span>
                </p>
                <p style={{ fontSize: "14px", marginTop: "2px" }}>
                  {oneLine([plan.forecast.sales.high ? `About ${moneyRange(plan.forecast.sales.low, plan.forecast.sales.high)}.` : "", plan.compare ?? `From your last ${plural(plan.forecast.used, "day")} like today.`])}
                </p>
              </>
            ) : (
              <>
                <p style={{ fontSize: "20px", fontWeight: "600", marginTop: "2px" }}>Not enough days yet</p>
                <p style={{ fontSize: "14px", marginTop: "2px" }}>Mitra gives a range after 3 earlier days of orders. So far it has {plural(days.length, "day")}.</p>
              </>
            )}
          </div>
          {grow?.stage === "growing" && <GrowList plan={grow} />}

          <p className="d" style={{ fontSize: "20px", marginTop: "16px" }}>
            {plan.r ? `Make ready by ${hourWord(readyBy(plan.avg, plan.hours))}` : "Make ready"}
          </p>
          {plan.items.length ? (
            plan.items.map((p) => (
              <div key={p.itemId} style={{ display: "flex", gap: "10px", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #dfe3dc" }}>
                <FoodDot food={p.item?.food} />
                <span style={{ flex: "1", fontSize: "15px" }}>
                  <b>{p.name}</b>
                  <br />
                  <span className="muted" style={{ fontSize: "13px" }}>
                    {p.reason}
                  </span>
                </span>
                <span style={{ textAlign: "right" }}>
                  <b className="num" style={{ fontSize: "20px" }}>
                    {rangeWords(p)}
                  </b>
                  <br />
                  <span className="muted" style={{ fontSize: "12px" }}>
                    {p.unit}
                  </span>
                </span>
              </div>
            ))
          ) : (
            <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
              {plan.forecast ? "Too few orders with items yet. Mitra suggests amounts after about 8 orders." : "Amounts come with the first forecast"}
            </p>
          )}

          {plan.r && (
            <>
              <p style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "14px", gap: "8px" }}>
                <b>Busiest hours</b>
                <span className="muted" style={{ fontSize: "13px", textAlign: "right" }}>
                  {rushWords(plan.r)}
                </span>
              </p>
              <HourBars hours={plan.hours} avg={plan.avg} label={`Orders by hour on ${plan.forecast ? `${WEEKDAYS[plan.forecast.weekday]}s` : "your days"}`} />
            </>
          )}

          <p className="muted" style={{ fontSize: "13px", marginTop: "8px", display: "flex", gap: "6px" }}>
            <Icon name="info" size={14} />
            <span>
              {plan.tested.length
                ? `Last ${plan.sameDay ? `${plan.tested.length} ${WEEKDAYS[plan.tested[0].weekday]}s` : plural(plan.tested.length, "day")}, the real total landed inside the range ${plan.tested.filter((c) => c.inside).length === 1 ? "once" : `${plan.tested.filter((c) => c.inside).length} times`}. `
                : "Mitra checks each forecast against the real total once a few days have passed. "}
              <Link style={{ fontWeight: "600" }} href="/console/mitra/accuracy" transitionTypes={["nav-forward"]}>
                How good is this?
              </Link>
            </span>
          </p>
        </>
      )}
    </PhoneScreen>
  );
}

export const Ai1TodayBoard = mitraBoard(ScreenAi1Today);

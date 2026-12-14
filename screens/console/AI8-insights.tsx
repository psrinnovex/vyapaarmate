"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, ConsoleMain } from "@/ui/vm";
import { awayRegulars, forecastDay, heatmap, nextDays, prepPlan, priceTip } from "@/features/mitra/engine";
import { addDays, hourWord, lower, plural, rangeWords, roundRupees, share, WEEKDAYS, WEEKDAYS_SHORT, WEEKDAYS_TWO } from "@/features/mitra/words";
import { inr } from "@/features/sync/format";
import { istDay } from "@/features/sync/model";
import { Connecting } from "./parts/live";
import { testStore } from "./parts/mitra";
import { RangeBars, useMitraLive } from "./parts/mitra-live";
import { settingsStore } from "./parts/settings-store";

/** Heat colour: leaf green, paler for fewer orders; grey where Mitra has no such day yet. */
const heat = (v: number | null, max: number) => (v === null || !max ? "#f2f4f0" : `rgba(6,112,42,${(0.12 + 0.88 * (v / max)).toFixed(2)})`);

/**
 * AI8 Insights (console): forecast ranges for the next 7 days, busy hours by weekday, what to make
 * ready for tomorrow, and the opportunities Mitra sees, each with the money it may be worth. The
 * same engine and the same numbers as the phone's page.
 */
export default function ScreenAi8Insights() {
  const { ready, shop, now, scope, days } = useMitraLive();
  const { skipped } = testStore.use();
  const settings = settingsStore.use().AI7 ?? {};
  const today = now ? istDay(now) : "";
  const data = useMemo(() => {
    if (!scope || !today) return null;
    const f = forecastDay(days, addDays(today, 1));
    const away = awayRegulars(scope).agreed;
    const bill = away.reduce((s, r) => s + r.customer.spent, 0) / Math.max(1, away.reduce((s, r) => s + r.customer.orders, 0));
    const third = Math.ceil(away.length / 3);
    return {
      ahead: nextDays(days, today),
      heat: heatmap(days, new Date(`${today}T12:00:00Z`).getUTCDay()),
      tomorrow: f,
      plan: prepPlan(scope, days, f),
      tip: priceTip(scope, days),
      away,
      back: { low: roundRupees(third * bill, 100, "down"), high: roundRupees(third * bill * 2, 100, "up") }
    };
  }, [scope, days, today]);

  const tip = data?.tip && settings.pricesAndCombos !== false && !((skipped[data.tip.id] ?? 0) > now) ? data.tip : null;
  const away = data && settings.regularsAndOffers !== false ? data.away : [];
  const span = days.length >= 28 ? "last 4 weeks" : `last ${plural(days.length, "day")}`;
  const peak = data?.heat.peak ?? null;

  return (
    <ConsoleMain style={{ padding: "20px 24px 32px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Insights
        </h1>
        <Link className="btn ink sm" href="/console/mitra/ask" transitionTypes={["nav-forward"]}>
          <Icon name="mic" size={18} />
          Ask Mitra
        </Link>
        <Link className="btn out sm" href="/console/mitra/accuracy" transitionTypes={["nav-forward"]}>
          Accuracy
        </Link>
      </div>
      {!ready || !data || !shop ? (
        <Connecting />
      ) : (
        <>
          <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
            Mitra for {shop.name}, on {shop.plan === "PRO" ? "Pro" : shop.plan === "GROWTH" ? "Growth" : "Free"}. Ranges show where the real number should land 8 days in 10.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
            <section style={{ flex: "1 1 420px", minWidth: "0" }}>
              <p className="d" style={{ fontSize: "22px" }}>
                Orders, next 7 days
              </p>
              {data.ahead.some((d) => d.forecast) ? (
                <RangeBars
                  height={200}
                  items={data.ahead.map((d) => ({ label: WEEKDAYS_SHORT[d.weekday], low: d.forecast?.low ?? 0, high: d.forecast?.high ?? 0, words: d.forecast ? rangeWords(d.forecast) : "" }))}
                  label={`Forecast orders: ${data.ahead.map((d) => `${WEEKDAYS[d.weekday]} ${d.forecast ? rangeWords(d.forecast) : "no forecast"}`).join(", ")}`}
                />
              ) : (
                <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
                  Forecasts start after 3 earlier days of orders. So far Mitra has {plural(days.length, "day")}.
                </p>
              )}
            </section>
            <section style={{ flex: "1 1 420px", minWidth: "0" }}>
              <p className="d" style={{ fontSize: "22px" }}>
                Busy hours, {span}
              </p>
              {data.heat.hours.length ? (
                <>
                  <div role="img" aria-label={peak ? `Busy hours by weekday. ${WEEKDAYS[peak.weekday]} ${hourWord(peak.hour)} is your peak.` : "Busy hours by weekday"} style={{ display: "grid", gridTemplateColumns: "52px repeat(7, 1fr)", gap: "4px", marginTop: "12px", fontSize: "12px" }}>
                    <span />
                    {data.heat.weekdays.map((w) => (
                      <span key={w} className="muted" style={{ textAlign: "center" }}>
                        {WEEKDAYS_TWO[w]}
                      </span>
                    ))}
                    {data.heat.hours.map((h, r) => (
                      <div key={h} style={{ display: "contents" }}>
                        <span className="muted">{hourWord(h)}</span>
                        {data.heat.cells[r].map((v, c) => (
                          <span key={c} style={{ height: "24px", borderRadius: "4px", background: heat(v, data.heat.max) }} />
                        ))}
                      </div>
                    ))}
                  </div>
                  <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
                    {peak ? `Darker means more orders. ${WEEKDAYS[peak.weekday]} ${hourWord(peak.hour)} is your peak.` : "Darker means more orders"}
                  </p>
                </>
              ) : (
                <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
                  Busy hours show after the first day of orders
                </p>
              )}
            </section>
          </div>

          {settings.prepAndStock !== false && (
            <>
              <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
                Make ready for tomorrow
              </p>
              {data.plan.length ? (
                <div style={{ overflowX: "auto", marginTop: "12px" }}>
                  <table className="tbl" style={{ minWidth: "640px" }}>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Forecast</th>
                        <th>Sold out?</th>
                        <th>Suggested stock</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.plan.map((p) => (
                        <tr key={p.itemId}>
                          <td>{p.name}</td>
                          <td>{rangeWords(p)}</td>
                          <td>{p.soldOut}</td>
                          <td>{p.suggested}</td>
                          <td>
                            <Link className="btn out sm" href="/console/menu" transitionTypes={["nav-forward"]} aria-label={`Set ${p.name} stock`}>
                              Set
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
                  {data.tomorrow ? "Too few orders with items yet. Mitra suggests amounts after about 8 orders." : "Amounts come with the first forecast"}
                </p>
              )}
            </>
          )}

          <p className="d" style={{ fontSize: "22px", marginTop: "24px" }}>
            Opportunities
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "10px" }}>
            {tip && (
              <Link className="card" style={{ flex: "1 1 260px", padding: "16px", textDecoration: "none", display: "grid", gap: "6px" }} href="/console/mitra/tip" transitionTypes={["nav-forward"]}>
                <b>
                  Try {lower(tip.name)} at {inr(tip.to)}
                </b>
                <span className="muted" style={{ fontSize: "14px" }}>
                  {share(tip.part)} orders have it, now {inr(tip.from)}
                </span>
                <span>
                  <b className="num" style={{ fontSize: "20px" }}>
                    {inr(tip.gainLow)} to {inr(tip.gainHigh)}
                  </b>{" "}
                  more a week
                </span>
              </Link>
            )}
            {away.length > 0 && (
              <Link className="card" style={{ flex: "1 1 260px", padding: "16px", textDecoration: "none", display: "grid", gap: "6px" }} href="/console/mitra/regulars" transitionTypes={["nav-forward"]}>
                <b>Bring back {plural(away.length, "regular")}</b>
                <span className="muted" style={{ fontSize: "14px" }}>
                  All agreed to offers; none came in a week
                </span>
                {data.back.high > 0 && (
                  <span>
                    <b className="num" style={{ fontSize: "20px" }}>
                      {inr(data.back.low)} to {inr(data.back.high)}
                    </b>{" "}
                    if a third come back once or twice
                  </span>
                )}
              </Link>
            )}
            {!tip && !away.length && (
              <p className="muted" style={{ fontSize: "14px" }}>
                No opportunities right now. New ones come from tomorrow&apos;s orders.
              </p>
            )}
          </div>
        </>
      )}
    </ConsoleMain>
  );
}

export const title = "Insights (console)";

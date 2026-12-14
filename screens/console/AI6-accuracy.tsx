"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { accuracy, backtest } from "@/features/mitra/engine";
import { plural, shortDate, WEEKDAYS_SHORT } from "@/features/mitra/words";
import { Connecting } from "./parts/live";
import { RangeBars, useMitraLive } from "./parts/mitra-live";

/**
 * AI6 How good is this: each of the last 14 days, the range Mitra would have given that morning
 * (from the days before it) against the real total, and how that compares with a simple guess.
 * The same check as the phone's, on the shop's own orders.
 */
export default function ScreenAi6Accuracy() {
  const { ready, days } = useMitraLive();
  const checks = useMemo(() => backtest(days, 14), [days]);
  const a = accuracy(checks);
  const better = a.naiveMiss === null ? null : a.miss < a.naiveMiss ? "Better than a simple guess." : a.miss === a.naiveMiss ? "About as good as a simple guess." : "Not better than a simple guess yet.";
  const guess = a.naiveKind === "week" ? "the same day last week" : "the day before's total";

  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <div data-console-dock style={{ display: "grid", gap: "8px" }}>
          <Link className="btn out lg" style={{ width: "100%" }} href="/console/mitra/settings" transitionTypes={["nav-forward"]}>
            AI settings
          </Link>
        </div>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/mitra" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          How good is this?
        </p>
      </div>
      <p style={{ fontSize: "15px", marginTop: "8px" }}>Each green bar is the range Mitra gave in the morning. Each dot is what really happened.</p>
      {!ready ? (
        <Connecting />
      ) : checks.length ? (
        <>
          <div className="panel" style={{ padding: "12px", marginTop: "12px" }}>
            <RangeBars
              height={124}
              items={checks.map((c) => ({ label: WEEKDAYS_SHORT[c.weekday].slice(0, 2), low: c.low, high: c.high, actual: c.actual }))}
              label={checks.map((c) => `${shortDate(c.day)}: range ${c.low} to ${c.high}, really ${c.actual}${c.inside ? "" : ", outside"}`).join(". ")}
            />
          </div>
          <p className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
            Last {plural(checks.length, "day")}. Red dots fell outside the range.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "12px" }}>
            {[
              { label: "Inside the range", value: `${a.inside} of ${a.n}`, sub: "days" },
              { label: "Usual miss", value: plural(a.miss, "order"), sub: "a day" }
            ].map((f) => (
              <div key={f.label} className="panel" style={{ flex: "1 1 150px", padding: "14px" }}>
                <p className="muted" style={{ fontSize: "13px" }}>
                  {f.label}
                </p>
                <p className="num" style={{ fontSize: "32px", lineHeight: "1.1" }}>
                  {f.value}
                </p>
                <p className="muted" style={{ fontSize: "13px", marginTop: "2px" }}>
                  {f.sub}
                </p>
              </div>
            ))}
          </div>
          {better && (
            <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
              <b>{better}</b> Using {guess} would have missed by {plural(a.naiveMiss ?? 0, "order")} a day; this misses by {a.miss}.
            </div>
          )}
        </>
      ) : (
        <p style={{ marginTop: "12px", lineHeight: "1.5" }}>
          Mitra checks each forecast once the day is over. The first check comes after 4 days of orders; so far it has {plural(days.length, "day")}.
        </p>
      )}
      <p style={{ fontWeight: "600", marginTop: "16px" }}>What it learns from</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: "20px", fontSize: "14px", display: "grid", gap: "6px" }}>
        <li>{days.length ? `Your own orders since ${shortDate(days[0].day)}. Forecasts get steadier after 4 weeks of orders.` : "Your own orders. Forecasts start after 3 days of orders."}</li>
        <li>The day of the week and the hour of each order</li>
        <li>Not yet: festivals, holidays and the weather. A rainy day or a festival can move the real number.</li>
      </ul>
    </PhoneScreen>
  );
}

export const title = "How good are the predictions";

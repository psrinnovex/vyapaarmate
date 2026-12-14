"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { awayRegulars, lastWeek, nextDays, testProgress } from "@/features/mitra/engine";
import { addDays, plural, rangeLong, rangeWords, shortDate, WEEKDAYS, WEEKDAYS_SHORT, WEEKDAYS_TE } from "@/features/mitra/words";
import { count, inr } from "@/features/sync/format";
import { istDay } from "@/features/sync/model";
import { offerState, offerWords } from "@/features/sync/offers";
import { BUSINESS } from "@/features/sync/business";
import { Connecting } from "./live";
import { ListenTelugu, testStore } from "./mitra";
import { mitraBoard, RangeBars, useMitraLive } from "./mitra-live";

const VERDICT: Record<string, { cls: string; text: string }> = {
  early: { cls: "chip", text: "Waiting" },
  keep: { cls: "chip ok", text: "Worked" },
  back: { cls: "chip bad", text: "Go back" },
  unclear: { cls: "chip", text: "No clear effect" }
};

const change = (now: number, before: number, money: boolean) => {
  const d = now - before;
  const amount = money ? inr(Math.abs(d)) : count(Math.abs(d));
  return d === 0 ? "Same as the 7 days before" : `${d > 0 ? "up" : "down"} ${amount} on the 7 days before`;
};

/**
 * AI4 Your week: the last seven days' sales and orders against the seven before, what the owner's
 * price tests and offers did, next week's forecast ranges, and regulars to bring back. The same
 * engine and numbers as the phone's.
 */
function ScreenAi4Weekly() {
  const { ready, world, now, scope, days } = useMitraLive();
  const { running } = testStore.use();
  const data = useMemo(() => {
    if (!scope) return null;
    const week = lastWeek(days, now);
    const ahead = nextDays(days, addDays(istDay(now), 1));
    const away = awayRegulars(scope).agreed.length;
    const offers = Object.values(world.offers).filter((o) => o.shopId === BUSINESS && offerState(o, istDay(now)) === "on");
    const tests = running.map((t) => ({ t, p: testProgress(t, world, BUSINESS, now) }));
    return { week, ahead, away, offers, tests };
  }, [scope, days, now, world, running]);
  const busiest = data?.ahead.filter((d) => d.forecast).sort((a, b) => (b.forecast?.mid ?? 0) - (a.forecast?.mid ?? 0))[0];
  const telugu = data
    ? [`ఈ వారం అమ్మకాలు ${Math.round(data.week.sales / 100)} రూపాయలు, ఆర్డర్లు ${data.week.orders}.`, busiest ? `వచ్చే వారం ${WEEKDAYS_TE[busiest.weekday]} ఎక్కువ ఆర్డర్లు వచ్చే అవకాశం ఉంది. ఇది అంచనా మాత్రమే.` : ""].join(" ")
    : "";

  const changes = data
    ? [
        ...data.tests.map(({ t, p }) => ({
          key: t.id,
          title: t.name,
          why: p.done ? p.words : `Day ${p.day} of 14. ${p.after === null ? "Too few days yet to tell" : p.words}`,
          chip: VERDICT[p.verdict]
        })),
        ...data.offers.map((o) => ({ key: o.id, title: `${o.code} offer`, why: `${offerWords(o, istDay(now))}. Used ${plural(o.uses, "time")} so far`, chip: { cls: "chip new", text: "Running" } }))
      ]
    : [];

  return (
    <PhoneScreen
      area="console"
      pad="48px 16px 0"
      bottom={
        <div data-console-dock style={{ display: "grid", gap: "8px" }}>
          <ListenTelugu className="btn ink lg" style={{ width: "100%" }} text={telugu}>
            <Icon name="speaker" size={18} />
            Listen in Telugu
          </ListenTelugu>
        </div>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/notifications" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Your week
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      {!ready || !data ? (
        <Connecting />
      ) : (
        <>
          <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
            {rangeLong(data.week.from, data.week.to)}. On every plan; tests and campaign results on Pro.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "10px" }}>
            {[
              { label: "Sales", value: inr(data.week.sales), sub: data.week.prev ? change(data.week.sales, data.week.prev.sales, true) : `From ${plural(data.week.days.length, "day")} with orders` },
              { label: "Orders", value: count(data.week.orders), sub: data.week.prev ? change(data.week.orders, data.week.prev.orders, false) : "No full week before to compare" }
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

          <p style={{ fontWeight: "600", marginTop: "16px" }}>What your changes did</p>
          <div style={{ marginTop: "6px" }}>
            {changes.length ? (
              changes.map((c, i) => (
                <div key={c.key} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < changes.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    <b>{c.title}</b>
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {c.why}
                    </span>
                  </span>
                  <span className={c.chip.cls}>{c.chip.text}</span>
                </div>
              ))
            ) : (
              <p className="muted" style={{ fontSize: "14px" }}>
                No tests or offers running. Start a test from a tip and it shows here.
              </p>
            )}
          </div>

          <p style={{ fontWeight: "600", marginTop: "16px" }}>Next week</p>
          {data.ahead.some((d) => d.forecast) ? (
            <>
              <RangeBars
                items={data.ahead.map((d) => ({ label: WEEKDAYS_SHORT[d.weekday], low: d.forecast?.low ?? 0, high: d.forecast?.high ?? 0 }))}
                label={`Forecast orders: ${data.ahead.map((d) => `${WEEKDAYS[d.weekday]} ${d.forecast ? rangeWords(d.forecast) : "no forecast"}`).join(", ")}`}
              />
              <p className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
                Forecast orders each day, low to high{busiest?.forecast ? `. Busiest: ${WEEKDAYS[busiest.weekday]} ${shortDate(busiest.day)}, ${rangeWords(busiest.forecast)}` : ""}
              </p>
            </>
          ) : (
            <p className="muted" style={{ fontSize: "14px" }}>
              Forecasts start after 3 earlier days of orders. So far Mitra has {plural(days.length, "day")}.
            </p>
          )}

          {data.away > 0 && (
            <Link className="panel" href="/console/mitra/regulars" transitionTypes={["nav-forward"]} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 16px", marginTop: "12px", color: "inherit", textDecoration: "none" }}>
              <span style={{ flex: "1" }}>
                <b>{data.away === 1 ? "1 regular hasn't come in a week" : `${count(data.away)} regulars haven't come in a week`}</b>
                <br />
                <span className="muted" style={{ fontSize: "13px" }}>
                  All agreed to offers
                </span>
              </span>
              <Icon name="users" size={22} />
            </Link>
          )}
        </>
      )}
    </PhoneScreen>
  );
}

export const Ai4WeeklyBoard = mitraBoard(ScreenAi4Weekly);

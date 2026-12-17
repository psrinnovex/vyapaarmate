"use client";

import { useMemo } from "react";
import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { fullPerson, quietHours, salonWeek, unsureBookings } from "@/features/mitra/engine";
import { addDays, hourSpan, plural, rangeShort, shortDate, WEEKDAYS, WEEKDAYS_SHORT } from "@/features/mitra/words";
import { time } from "@/features/sync/format";
import { istDay } from "@/features/sync/model";
import { useClient } from "@/features/sync/react";
import { Connecting, SALON_SHOP } from "./live";
import { useLocal } from "./local-store";
import { OnceButton } from "./mitra";
import { GrowList, mitraBoard, useGrowPlan, useKindBoard, useMitraLive } from "./mitra-live";
import { salonStore, serviceName } from "./salon";

const LIKELY = "rgba(30,201,38,.5)";

/**
 * AI11 Week ahead (salon): each day's bookings and the visits the forecast says are likely to add,
 * the quietest stretch to offer to customers who agreed to offers, bookings that may not turn up,
 * and anyone booked solid. The same engine as the phone's board.
 */
function ScreenAi11Salon() {
  const { ready, shop, world, now, scope, days } = useMitraLive(SALON_SHOP);
  const grow = useGrowPlan(scope, days);
  useKindBoard(shop?.kind, "salon");
  const salon = useLocal(salonStore);
  const client = useClient();
  const today = now ? istDay(now) : "";
  const data = useMemo(() => {
    if (!scope || !today) return null;
    const week = salonWeek(scope, days, today);
    const later = week.slice(1);
    const quietDay = later.length ? [...later].sort((a, b) => a.bookedPart + a.likelyPart - (b.bookedPart + b.likelyPart))[0] : null;
    const quiet = quietDay ? quietHours(days, quietDay.weekday) : null;
    const busyDay = [...week].sort((a, b) => b.booked - a.booked)[0];
    const full = busyDay && busyDay.booked ? fullPerson(world, SALON_SHOP, salon, busyDay.day) : null;
    const agreed = Object.values(world.customers).filter((c) => c.shopId === SALON_SHOP && c.offers).length;
    return { week, quietDay, quiet, busyDay, full, agreed, unsure: unsureBookings(scope) };
  }, [scope, days, today, world, salon]);

  const remind = () => {
    if (!data) return false;
    let ok = 0;
    for (const o of data.unsure) {
      const at = o.slot ?? o.createdAt;
      const text = `Reminder: your ${serviceName(o).toLowerCase()} is on ${WEEKDAYS[new Date(at + 330 * 60_000).getUTCDay()]} ${shortDate(istDay(at))} at ${time(at)}. Reply if you can't come.`;
      if (client.mutate("message.remind", { shopId: SALON_SHOP, customerId: o.customerId, text }).ok) ok += 1;
    }
    return ok > 0;
  };

  const tips = data
    ? [
        data.quietDay && data.quiet && data.agreed
          ? {
              key: "quiet",
              title: `${WEEKDAYS[data.quietDay.weekday]} ${hourSpan(data.quiet.start, data.quiet.end)} looks empty`,
              why: `Offer it to ${plural(data.agreed, "customer")} who agreed to offers`,
              right: (
                <Link className="btn out sm" href="/console/campaigns/new" transitionTypes={["nav-forward"]}>
                  Offer
                </Link>
              )
            }
          : null,
        data.unsure.length
          ? {
              key: "unsure",
              title: `${plural(data.unsure.length, "booking")} may not turn up`,
              why: "Booked 6+ days ahead by first-time customers. A reminder helps them keep the time.",
              right: <OnceButton label="Remind" done="Queued" message={`Reminder queued for ${plural(data.unsure.length, "customer")}`} onDo={remind} />
            }
          : null,
        data.full && data.busyDay
          ? {
              key: "full",
              title: `${data.full.person.name} is booked solid on ${WEEKDAYS[data.busyDay.weekday]}`,
              why: data.full.free ? `Move a walk-in hour to ${data.full.free.person.name}, who has ${plural(data.full.free.hours, "hour")} free that day` : "Nobody else has an hour free that day",
              right: (
                <Link className="btn out sm" href="/console/staff/hours" transitionTypes={["nav-forward"]}>
                  See
                </Link>
              )
            }
          : null
      ].filter((t): t is NonNullable<typeof t> => t !== null)
    : [];

  return (
    <PhoneScreen area="console" pad="48px 16px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link aria-label="Back" style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }} href="/console/bookings" transitionTypes={["nav-back"]}>
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Week ahead
        </p>
        <span className="chip" style={{ background: "#000", color: "#1ec926" }}>
          <Icon name="star" size={14} />
          Mitra
        </span>
      </div>
      {!ready || !data || !shop ? (
        <Connecting />
      ) : (
        <>
          <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
            {shop.name}, {rangeShort(today, addDays(today, 6))}
          </p>
          {grow && grow.stage !== "growing" && <GrowList plan={grow} style={{ marginTop: "12px" }} />}
          <div role="img" aria-label={data.week.map((d) => `${WEEKDAYS[d.weekday]}: ${plural(d.booked, "booking")}, about ${d.likely} more likely`).join(". ")} style={{ display: "flex", gap: "6px", marginTop: "12px" }}>
            {data.week.map((d) => (
              <div key={d.day} style={{ flex: "1" }}>
                <div style={{ height: "72px", display: "flex", flexDirection: "column-reverse", borderRadius: "6px", overflow: "hidden", background: "#f2f4f0" }}>
                  <span style={{ height: `${Math.round(d.bookedPart * 100)}%`, background: "#000" }} />
                  <span style={{ height: `${Math.round(d.likelyPart * 100)}%`, background: LIKELY }} />
                </div>
                <p className="muted" style={{ fontSize: "11px", textAlign: "center", marginTop: "4px" }}>
                  {WEEKDAYS_SHORT[d.weekday]}
                </p>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginTop: "8px", fontSize: "12px" }}>
            <span>
              <span style={{ display: "inline-block", width: "12px", height: "12px", background: "#000", borderRadius: "2px", verticalAlign: "-2px" }} /> Booked
            </span>
            <span>
              <span style={{ display: "inline-block", width: "12px", height: "12px", background: LIKELY, borderRadius: "2px", verticalAlign: "-2px" }} /> Likely to fill
            </span>
            <span className="muted">Grey: likely empty</span>
          </div>
          {!days.length && (
            <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
              Likely visits show after 3 earlier days of bookings
            </p>
          )}
          {grow?.stage === "growing" && <GrowList plan={grow} />}
          <p style={{ fontWeight: "600", marginTop: "16px" }}>Tips</p>
          <div style={{ marginTop: "6px" }}>
            {tips.length ? (
              tips.map((t, i) => (
                <div key={t.key} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < tips.length - 1 ? "1px solid #dfe3dc" : undefined }}>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    <b>{t.title}</b>
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {t.why}
                    </span>
                  </span>
                  {t.right}
                </div>
              ))
            ) : (
              <p className="muted" style={{ fontSize: "14px" }}>
                No tips this week. New ones come from tomorrow&apos;s bookings.
              </p>
            )}
          </div>
        </>
      )}
    </PhoneScreen>
  );
}

export const Ai11SalonBoard = mitraBoard(ScreenAi11Salon);

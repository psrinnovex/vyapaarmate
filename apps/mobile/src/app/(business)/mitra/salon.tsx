import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { time } from "@shared/sync/format";
import { Button, color, haptic, Muted, Screen, Skeleton, Text, useReduceMotion } from "@/ui";
import { refresh, useClient } from "@/sync";
import { routes } from "@/routes";
import { salonStore, useLocal } from "@/screens/business/stores";
import { serviceName } from "@/screens/business/service-rules";
import { fullPerson, quietHours, salonWeek, unsureBookings } from "@/screens/mitra/engine";
import { MitraChip, MitraHead, OnceButton, TipRow, Title, useMitraData } from "@/screens/mitra/parts";
import { GrowList, useGrowPlan } from "@/screens/mitra/grow";
import { addDays, hourSpan, plural, rangeShort, shortDate, WEEKDAYS, WEEKDAYS_SHORT } from "@/screens/mitra/words";
import Animated, { FadeIn } from "react-native-reanimated";

/**
 * AI11 Week ahead (salon): each day's bookings and the visits the forecast says are likely to add,
 * the quietest stretch to offer to customers who agreed to offers, bookings that may not turn up,
 * and anyone booked solid.
 */
export default function MitraSalon() {
  const { shopId, shop, world, ready, now, scope, days } = useMitraData();
  const grow = useGrowPlan(scope, days);
  const salon = useLocal(salonStore);
  const client = useClient();
  const reduce = useReduceMotion();
  const today = istDay(now);
  const data = useMemo(() => {
    if (!scope || !shopId) return null;
    const week = salonWeek(scope, days, today);
    const later = week.slice(1);
    const quietDay = later.length ? [...later].sort((a, b) => a.bookedPart + a.likelyPart - (b.bookedPart + b.likelyPart))[0] : null;
    const quiet = quietDay ? quietHours(days, quietDay.weekday) : null;
    const busyDay = [...week].sort((a, b) => b.booked - a.booked)[0];
    const full = busyDay && busyDay.booked ? fullPerson(world, shopId, salon, busyDay.day) : null;
    const agreed = Object.values(world.customers).filter((c) => c.shopId === shopId && c.offers).length;
    return { week, quietDay, quiet, busyDay, full, agreed, unsure: unsureBookings(scope) };
  }, [scope, shopId, days, today, world, salon]);

  const back = routes.business.bookings as string;
  if (!ready || !data || !shop || !shopId) {
    return (
      <Screen pad={[48, 16, 0]}>
        <MitraHead title="Week ahead" backTo={back} right={<MitraChip />} />
        <Skeleton h={96} r={14} style={{ marginTop: 12 }} />
        <Skeleton h={160} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const { week, quietDay, quiet, busyDay, full, agreed, unsure } = data;
  const remind = () => {
    let ok = 0;
    for (const o of unsure) {
      const at = o.slot ?? o.createdAt;
      const text = `Reminder: your ${serviceName(o).toLowerCase()} is on ${WEEKDAYS[new Date(at + 330 * 60_000).getUTCDay()]} ${shortDate(istDay(at))} at ${time(at)}. Reply if you can't come.`;
      if (client.mutate("message.remind", { shopId, customerId: o.customerId, text }).ok) ok += 1;
    }
    if (!ok) return false;
    haptic.success();
    return true;
  };

  const tips = [
    quietDay && quiet && agreed
      ? {
          key: "quiet",
          title: `${WEEKDAYS[quietDay.weekday]} ${hourSpan(quiet.start, quiet.end)} looks empty`,
          why: `Offer it to ${plural(agreed, "customer")} who agreed to offers`,
          right: (
            <Button size="sm" tone="out" onPress={() => router.push(routes.business.campaignNew)}>
              Offer
            </Button>
          ),
        }
      : null,
    unsure.length
      ? {
          key: "unsure",
          title: `${plural(unsure.length, "booking")} may not turn up`,
          why: "Booked 6+ days ahead by first-time customers. A reminder helps them keep the time.",
          right: <OnceButton label="Remind" done="Queued" message={`Reminder queued for ${plural(unsure.length, "customer")}`} onDo={remind} />,
        }
      : null,
    full && busyDay
      ? {
          key: "full",
          title: `${full.person.name} is booked solid on ${WEEKDAYS[busyDay.weekday]}`,
          why: full.free ? `Move a walk-in hour to ${full.free.person.name}, who has ${plural(full.free.hours, "hour")} free that day` : "Nobody else has an hour free that day",
          right: (
            <Button size="sm" tone="out" onPress={() => router.push(routes.business.staffHours(full.person.id))}>
              See
            </Button>
          ),
        }
      : null,
  ].filter((t): t is NonNullable<typeof t> => t !== null);

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <MitraHead title="Week ahead" backTo={back} right={<MitraChip />} />
      <Muted size={14} style={{ marginTop: 4 }}>
        {shop.name}, {rangeShort(today, addDays(today, 6))}
      </Muted>

      {grow && grow.stage !== "growing" ? <GrowList plan={grow} style={{ marginTop: 12 }} /> : null}

      <Animated.View
        entering={reduce ? undefined : FadeIn.duration(320)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={week.map((d) => `${WEEKDAYS[d.weekday]}: ${plural(d.booked, "booking")}, about ${d.likely} more likely`).join(". ")}
        style={{ flexDirection: "row", gap: 8, marginTop: 12 }}
      >
        {week.map((d) => (
          <View key={d.day} style={{ flex: 1 }}>
            <View style={{ height: 72, borderRadius: 6, overflow: "hidden", backgroundColor: color.counter, flexDirection: "column-reverse" }}>
              <View style={{ height: `${Math.round(d.bookedPart * 100)}%`, backgroundColor: color.ink }} />
              <View style={{ height: `${Math.round(d.likelyPart * 100)}%`, backgroundColor: "rgba(30,201,38,0.5)" }} />
            </View>
            <Muted size={11} center style={{ marginTop: 4 }}>
              {WEEKDAYS_SHORT[d.weekday]}
            </Muted>
          </View>
        ))}
      </Animated.View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 8 }}>
        <Legend fill={color.ink} label="Booked" />
        <Legend fill="rgba(30,201,38,0.5)" label="Likely to fill" />
        <Muted size={12}>Grey: likely empty</Muted>
      </View>
      {!days.length ? (
        <Muted size={13} style={{ marginTop: 8 }}>
          Likely visits show after 3 earlier days of bookings
        </Muted>
      ) : null}

      {grow?.stage === "growing" ? <GrowList plan={grow} /> : null}

      <Title style={{ marginTop: 16 }}>Tips</Title>
      {tips.length ? (
        tips.map((t, i) => <TipRow key={t.key} title={t.title} why={t.why} right={t.right} divider={i < tips.length - 1} />)
      ) : (
        <Muted size={14} style={{ marginTop: 4 }}>
          No tips this week. New ones come from tomorrow&apos;s bookings.
        </Muted>
      )}
    </Screen>
  );
}

function Legend({ fill, label }: { fill: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
      <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: fill }} />
      <Text size={12}>{label}</Text>
    </View>
  );
}

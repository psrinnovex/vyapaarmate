import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { date, time, weekday } from "@shared/sync/format";
import type { Order, World } from "@shared/sync/model";
import { Arrive, Button, Chip, ChipFilter, color, FlashOnChange, Headline, LiveDot, Muted, Num, Panel, Rule, Screen, Seg, ShopBoard, Skeleton, Text } from "@/ui";
import { refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { useFresh } from "@/screens/business/fresh";
import { SalonWalkIn } from "@/screens/business/salon-parts";
import { bookingState, bookings, clock, hoursOn, istMidnight, istMinutes, onLeave, serviceMinutes, serviceName, slotOf, staffFor, type Person, type Salon } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { salonStore, useLocal } from "@/screens/business/stores";

const ROW = 64;
const DAY = 86_400_000;

/**
 * B20 Bookings (salon): today's calendar, one person at a time on the phone (the tablet board shows
 * them side by side), live; the week as a list; Add walk-in.
 */
export default function Bookings() {
  const { world, ready, shop, shopId, fits } = useShop("service");
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const [week, setWeek] = useState(false);
  const [walkIn, setWalkIn] = useState(false);
  const [who, setWho] = useState(0);
  const midnight = istMidnight(now);
  const all = useMemo(() => bookings(world, shopId).sort((a, b) => slotOf(a) - slotOf(b)), [world, shopId]);
  const today = all.filter((o) => slotOf(o) >= midnight && slotOf(o) < midnight + DAY);
  const fresh = useFresh(ready, all.map((o) => o.id));

  if (!fits) return <NotForThisShop title="Bookings are for salons and clinics" text="This shop takes orders. Find them on the Orders tab." />;
  const title = `Bookings, ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" }).format(now)}`;
  const person = salon.people[Math.min(who, salon.people.length - 1)];

  return (
    <Screen pad={[48, 16, 0]} back onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        {shop ? <ShopBoard shop={shop} size={14} /> : <Skeleton w={120} h={44} />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <LiveDot />
          <Text size={14} weight={600}>
            Live
          </Text>
        </View>
      </View>
      <Headline size={28} style={{ marginTop: 12 }}>
        {title}
      </Headline>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        <Seg items={["Day", "Week"]} index={week ? 1 : 0} onChange={(i) => setWeek(i === 1)} label="View" style={{ width: 160 }} />
        <View style={{ flex: 1 }} />
        <Button size="sm" icon="plus" onPress={() => setWalkIn(true)}>
          Add walk-in
        </Button>
      </View>
      {!ready ? (
        <Skeleton h={320} r={14} style={{ marginTop: 16 }} />
      ) : week ? (
        <WeekList world={world} salon={salon} all={all} midnight={midnight} now={now} />
      ) : !person ? (
        <Panel style={{ marginTop: 16, padding: 16, gap: 4 }}>
          <Text weight={600}>Add the people who take bookings</Text>
          <Muted size={14} lh={1.5}>
            Each person gets their own day here, with their hours and time off
          </Muted>
          <Button size="sm" tone="ink" onPress={() => router.push(routes.business.staffHours("new"))} style={{ marginTop: 8, alignSelf: "flex-start" }}>
            Add a person
          </Button>
        </Panel>
      ) : (
        <>
          <ChipFilter
            label="Whose bookings"
            index={who}
            onChange={setWho}
            items={salon.people.map((p) => ({ label: `${p.name} ${today.filter((o) => staffFor(o, salon) === p.id).length}` }))}
            style={{ marginTop: 16 }}
          />
          <Muted size={14} style={{ marginTop: 8 }}>
            {personLine(person, today.filter((o) => staffFor(o, salon) === person.id).length, now)}
          </Muted>
          <DayColumn world={world} person={person} list={today.filter((o) => staffFor(o, salon) === person.id)} now={now} fresh={fresh} />
        </>
      )}
      {shop && <SalonWalkIn open={walkIn} onClose={() => setWalkIn(false)} world={world} shopId={shopId} salon={salon} now={now} />}
    </Screen>
  );
}

function personLine(p: Person, n: number, now: number) {
  const leave = onLeave(p, now);
  const h = hoursOn(p, now);
  if (leave) return `${p.name} is on leave, ${leave.why.toLowerCase()}`;
  if (!h) return `${p.name} is off today`;
  const hours = `${clock(h.h.start)} to ${clock(h.h.end)}`;
  return `${p.name}, ${hours}, ${n} ${n === 1 ? "booking" : "bookings"}`;
}

/** One person's day in half hours: bookings as blocks, time off shaded, a red line at now. */
function DayColumn({ world, person, list, now, fresh }: { world: World; person: Person; list: Order[]; now: number; fresh: (id: string) => boolean }) {
  const h = hoursOn(person, now);
  let startMin = 10 * 60;
  let endMin = 20 * 60 + 30;
  for (const o of list) {
    const m = istMinutes(slotOf(o));
    startMin = Math.min(startMin, Math.floor(m / 30) * 30);
    endMin = Math.max(endMin, Math.ceil((m + serviceMinutes(world, o)) / 30) * 30);
  }
  endMin = Math.min(endMin, 24 * 60);
  const rows = Math.max(10, (endMin - startMin) / 30);
  const nowTop = ((istMinutes(now) - startMin) / 30) * ROW;
  const leaveFrom = h ? h.end : startMin;

  return (
    <View style={{ flexDirection: "row", marginTop: 12, borderTopWidth: 1, borderTopColor: color.rule }}>
      <View style={{ width: 52 }}>
        {Array.from({ length: rows }, (_, i) => {
          const m = startMin + i * 30;
          return (
            <Num key={i} size={15} color={color.smoke} style={{ height: ROW, paddingTop: 8 }}>
              {`${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`}
            </Num>
          );
        })}
      </View>
      <View style={{ flex: 1, height: rows * ROW, borderLeftWidth: 1, borderLeftColor: color.rule }}>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={{ position: "absolute", top: (i + 1) * ROW - 1, left: 0, right: 0, height: 1, backgroundColor: color.counter }} />
        ))}
        {leaveFrom < startMin + rows * 30 && (
          <View style={{ position: "absolute", top: Math.max(0, ((leaveFrom - startMin) / 30) * ROW), left: 0, right: 0, bottom: 0, backgroundColor: color.counter, alignItems: "center", justifyContent: "center" }}>
            <Text weight={600} color={color.smoke}>
              {h ? "On leave" : "Off today"}
            </Text>
          </View>
        )}
        {list.map((o) => {
          const top = ((istMinutes(slotOf(o)) - startMin) / 30) * ROW + 4;
          const height = Math.max(ROW - 8, (serviceMinutes(world, o) / 30) * ROW - 8);
          const block = <Block world={world} order={o} height={height} now={now} />;
          return (
            <View key={o.id} style={{ position: "absolute", top, left: 4, right: 4, height }}>
              {fresh(o.id) ? <Arrive from="fade">{block}</Arrive> : block}
            </View>
          );
        })}
        {nowTop >= 0 && nowTop <= rows * ROW && (
          <View accessible accessibilityLabel={`Now, ${time(now)}`} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: nowTop, height: 2, backgroundColor: color.alert }}>
            <View style={{ position: "absolute", left: -6, top: -5, width: 12, height: 12, borderRadius: 6, backgroundColor: color.alert }} />
          </View>
        )}
      </View>
    </View>
  );
}

function Block({ world, order, height, now }: { world: World; order: Order; height: number; now: number }) {
  const st = bookingState(order, now);
  const at = slotOf(order);
  const end = at + serviceMinutes(world, order) * 60_000;
  const dark = order.status === "PREPARING";
  const done = order.status === "DELIVERED";
  const ink = dark ? color.paper : color.ink;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${serviceName(order)}, ${order.customer}, ${time(at)}, ${st.word}`}
      onPress={() => router.push(routes.business.booking(order.id))}
      style={({ pressed }) => ({
        height,
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 12,
        overflow: "hidden",
        backgroundColor: dark ? color.ink : done ? color.counter : color.paper,
        borderWidth: dark || done ? 0 : 2,
        borderStyle: order.status === "NEW" ? "dashed" : "solid",
        borderColor: color.ink,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text size={15} weight={600} color={ink}>
          {serviceName(order)}
        </Text>
        <FlashOnChange value={st.word} style={{ borderRadius: 999 }}>
          {st.word === "Running late" || st.word === "Asks to book" ? (
            <Chip tone={st.tone} height={24} size={12}>
              {st.word}
            </Chip>
          ) : st.word === "Confirmed" ? null : (
            <Text size={13} color={dark ? color.signal : color.smoke}>
              {st.word}
            </Text>
          )}
        </FlashOnChange>
      </View>
      <Text size={14} color={ink} numberOfLines={1}>
        {order.customer}
        {height > ROW ? `, ${time(at)} to ${time(end)}` : ""}
      </Text>
      {order.pay === "COMPLETED" && height > ROW && (
        <View style={{ flexDirection: "row", marginTop: 4 }}>
          <Chip tone="ok" height={24} size={12}>
            {`Fee paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}`}
          </Chip>
        </View>
      )}
    </Pressable>
  );
}

function WeekList({ world, salon, all, midnight, now }: { world: World; salon: Salon; all: Order[]; midnight: number; now: number }) {
  const days = Array.from({ length: 7 }, (_, i) => midnight + i * DAY);
  return (
    <View style={{ marginTop: 16, gap: 16 }}>
      {days.map((d) => {
        const list = all.filter((o) => slotOf(o) >= d && slotOf(o) < d + DAY);
        return (
          <View key={d}>
            <Text weight={600}>
              {weekday(d + DAY / 2)} {date(d + DAY / 2)}{" "}
              <Text size={13} muted>
                {list.length ? `${list.length} ${list.length === 1 ? "booking" : "bookings"}` : "No bookings yet"}
              </Text>
            </Text>
            <Rule style={{ marginTop: 4 }} />
            {list.map((o) => {
              const st = bookingState(o, now);
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="link"
                  onPress={() => router.push(routes.business.booking(o.id))}
                  style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingVertical: 12, alignItems: "center", borderBottomWidth: 1, borderBottomColor: color.counter, backgroundColor: pressed ? color.counter : "transparent" })}
                >
                  <Num size={17} style={{ width: 72 }}>
                    {time(slotOf(o))}
                  </Num>
                  <View style={{ flex: 1 }}>
                    <Text size={15}>
                      <Text size={15} weight={600}>
                        {serviceName(o)}
                      </Text>
                      , {o.customer}
                    </Text>
                    <Muted size={13}>
                      {salon.people.some((p) => p.id === staffFor(o, salon)) ? `With ${salon.people.find((p) => p.id === staffFor(o, salon))?.name}, ` : ""}
                      {serviceMinutes(world, o)} min
                    </Muted>
                  </View>
                  <Chip tone={st.tone} height={24} size={12}>
                    {st.word}
                  </Chip>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

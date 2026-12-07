import { Fragment, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr, plural, time } from "@shared/sync/format";
import { Button, Card, Chip, color, haptic, Headline, Num, Screen, Skeleton, Slip, Text } from "@/ui";
import { refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { atIST, clock, dayNumber, istDayOf, itemsOf, openLine, orderByKey, queueOf, shortDate, slotsFor, weekdayShort } from "@/screens/customer/data";
import { useShop } from "@/screens/customer/hooks";
import { TitleBar } from "@/screens/customer/kit";
import { getShopState, setCart, startCart, useShopState } from "@/screens/customer/store";

function initials(name: string) {
  return name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * C04 Pick a time: five days, then the free times (taken ones struck through); at a clinic the
 * doctor and "Join today's queue" first. `reschedule` moves an existing booking (C13).
 */
export default function PickTime() {
  const { slug = "", reschedule } = useLocalSearchParams<{ slug: string; reschedule?: string }>();
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const now = useClock(30_000);
  const [dayIndex, setDayIndex] = useState(0);
  const shopId = shop?.id;

  useEffect(() => {
    if (!ready || !loaded || !shop) return;
    const old = reschedule ? orderByKey(world, reschedule) : null;
    if (old && old.shopId === shop.id && getShopState().cart.replaces !== old.id) {
      startCart(
        shop.id,
        old.lines.map((l) => ({ itemId: l.itemId, qty: 1 })),
        { type: "SERVICE_AT_LOCATION", replaces: old.id },
      );
      return;
    }
    const c = getShopState().cart;
    if (!(c.shopId === shop.id && c.lines.length)) {
      const first = itemsOf(world, shop.id).find((i) => i.available);
      if (first) startCart(shop.id, [{ itemId: first.id, qty: 1 }], { type: "SERVICE_AT_LOCATION" });
    }
  }, [ready, loaded, shopId, reschedule]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => Array.from({ length: 5 }, (_, i) => istDayOf(now + i * 86_400_000)), [now]);
  if (!shop) {
    return (
      <Screen>
        <View style={{ gap: 12 }}>
          <Skeleton h={28} w={240} />
          <Skeleton h={80} />
          <Skeleton h={200} />
        </View>
      </Screen>
    );
  }
  const clinic = shop.kind === "clinic";
  const services = cart.shopId === shop.id ? cart.lines.map((l) => world.items[l.itemId]).filter(Boolean) : [];
  const duration = Math.max(
    15,
    services.reduce((s, i) => s + (i.minutes ?? 15), 0),
  );
  const fee = services.reduce((s, i) => s + i.price, 0);
  const day = days[dayIndex] ?? days[0];
  const slots = slotsFor(world, shop, day, duration, now, cart.replaces);
  const groups = [
    { name: "Morning", list: slots.filter((s) => s.minutes < 720) },
    { name: "Afternoon", list: slots.filter((s) => s.minutes >= 720 && s.minutes < 1020) },
    { name: "Evening", list: slots.filter((s) => s.minutes >= 1020) },
  ].filter((g) => g.list.length);
  const q = queueOf(world, shop.id, now);
  const open = openLine(shop, now);
  const ahead = q.waiting.length + (q.seeing ? 1 : 0);
  const chosen = cart.shopId === shop.id && cart.lines.length && cart.slot && cart.slot > now ? cart.slot : null;

  return (
    <Screen
      onRefresh={refresh}
      dock={
        <Button size="lg" full disabled={!chosen} onPress={() => router.push(routes.customer.checkout)}>
          {chosen ? `Book ${shortDate(chosen)}, ${time(chosen)}` : "Choose a time"}
        </Button>
      }
    >
      <TitleBar title={cart.replaces ? "Change the time" : services.map((s) => s.name).join(", ") || "Pick a time"} size={24} back={routes.customer.shop(slug)} />
      <Text size={14} muted>
        {shop.name}, {shop.area}, {shop.city}. {inr(fee)}, about {duration} minutes
      </Text>
      {clinic && (
        <>
          <Card style={{ marginTop: 16, padding: 16, flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" }} accessible={false}>
              <Headline size={18} color={color.paper}>
                {initials(shop.owner)}
              </Headline>
            </View>
            <View style={{ flex: 1 }}>
              <Text size={15} weight={700} lh={1.4}>
                {shop.owner}
              </Text>
              <Text size={14} lh={1.4}>
                Consults at {shop.name}
              </Text>
              <Text size={14} lh={1.4} muted>
                {shop.hours}
              </Text>
            </View>
          </Card>
          <Slip
            onPress={() => router.push(routes.customer.queue(slug))}
            accessibilityLabel={`Join today's queue. You would be token ${q.next}.`}
            style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 16, marginTop: 16 }}
          >
            <View style={{ flex: 1 }}>
              <Text weight={700}>Join today&apos;s queue</Text>
              <Text size={14} muted>
                You would be token {q.next}. {ahead === 0 ? "Nobody is waiting." : `About ${plural(ahead, "person", "people")} ahead.`}
              </Text>
            </View>
            <Chip tone={open.open ? "ok" : "bad"}>{open.open ? "Open now" : "Closed"}</Chip>
          </Slip>
          <Text weight={600} style={{ marginTop: 20 }}>
            Or book a time
          </Text>
        </>
      )}
      <View accessibilityRole="radiogroup" accessibilityLabel="Day" style={{ flexDirection: "row", gap: 8, marginTop: clinic ? 12 : 20 }}>
        {days.map((d, i) => {
          const at = atIST(d, 720);
          const on = i === dayIndex;
          return (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={i === 0 ? "Today" : shortDate(at)}
              onPress={() => {
                haptic.select();
                setDayIndex(i);
              }}
              style={{
                flex: 1,
                alignItems: "center",
                borderWidth: on ? 2 : 1,
                borderColor: on ? color.ink : color.rule,
                borderRadius: 10,
                paddingVertical: 8,
                margin: on ? 0 : 1,
                backgroundColor: on ? color.ink : color.paper,
              }}
            >
              <Text size={13} color={on ? color.paper : color.ink}>
                {i === 0 ? "Today" : weekdayShort(at)}
              </Text>
              <Num size={20} color={on ? color.paper : color.ink}>
                {dayNumber(at)}
              </Num>
            </Pressable>
          );
        })}
      </View>
      {!groups.length && (
        <Text muted style={{ marginTop: 16 }}>
          No times left on this day. Try the next day.
        </Text>
      )}
      <View accessibilityRole="radiogroup" accessibilityLabel="Time">
        {groups.map((g) => (
          <Fragment key={g.name}>
            <Text size={13} muted style={{ marginTop: 12 }}>
              {g.name}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {g.list.map((s) => {
                const on = cart.slot === s.at;
                return (
                  <Pressable
                    key={s.at}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: s.taken }}
                    accessibilityLabel={`${shortDate(s.at)}, ${clock(s.minutes)}${s.taken ? ", taken" : ""}`}
                    disabled={s.taken}
                    onPress={() => {
                      haptic.select();
                      setCart({ slot: s.at, queue: false });
                    }}
                    style={({ pressed }) => ({
                      // Four to a row: 4 × 23.2% plus three 8 px gaps fits phone widths.
                      width: "23.2%",
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 8,
                      borderWidth: on ? 2 : 1,
                      borderColor: on ? color.ink : s.taken ? color.counter : color.rule,
                      backgroundColor: on ? color.signal : s.taken ? color.counter : pressed ? color.counter : color.paper,
                    })}
                  >
                    <Num size={16} color={s.taken ? color.stone : color.ink} style={s.taken ? { textDecorationLine: "line-through" } : undefined}>
                      {s.label}
                    </Num>
                  </Pressable>
                );
              })}
            </View>
          </Fragment>
        ))}
      </View>
      {clinic && (
        <Text size={13} muted style={{ marginTop: 12 }}>
          Please do not share symptoms or health details here. Tell the doctor at your visit.
        </Text>
      )}
    </Screen>
  );
}

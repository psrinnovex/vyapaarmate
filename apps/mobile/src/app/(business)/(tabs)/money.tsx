import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr, time } from "@shared/sync/format";
import type { Order, Payment } from "@shared/sync/model";
import { Act, arrive, Button, Card, Chip, color, CountUp, FlashOnChange, haptic, Headline, Muted, Num, Screen, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot, useSyncEvents } from "@/sync";
import { routes } from "@/routes";
import { moneySums, shopRows, waitingOrders } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";
import { useReceive } from "@/screens/business/receive";
import { Stat } from "@/screens/business/parts";
import { FeeCard } from "@/screens/business/fee-balance";

const dayChip = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/**
 * B26 Money: today's confirmed money (UPI to the bank and cash), the VyapaarMate balance for order
 * fees with its top-up, the payments waiting for the owner's Received or Cash taken tap, and the
 * confirmed list. Live: a payment confirmed on another
 * device moves here at once.
 */
export default function MoneyTab() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(30_000);
  const receive = useReceive();
  const reduce = useReduceMotion();
  const [all, setAll] = useState(false);
  const shop = shopId ? world.shops[shopId] : undefined;

  // Money confirmed on another device (the counter, the soundbox): a light buzz here too.
  useSyncEvents(
    (event, own) => {
      if (!own && event.kind === "payment.received" && event.shopId === shopId) haptic.success();
    },
    [shopId],
  );

  const data = useMemo(() => {
    const { orders, payments } = shopRows(world, shopId ?? "");
    const sums = moneySums(payments, now);
    const waiting = waitingOrders(orders, now).sort((a, b) => (ops.snoozed[a.id] ?? 0) - (ops.snoozed[b.id] ?? 0) || a.createdAt - b.createdAt);
    return { ...sums, waiting };
  }, [world, shopId, now, ops.snoozed]);
  const shown = all ? data.paid : data.paid.slice(0, 6);

  if (!ready || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <Headline size={30}>Money</Headline>
        <Skeleton w={200} h={56} r={10} style={{ marginTop: 16 }} />
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          <Skeleton w="48%" h={64} r={14} />
          <Skeleton w="48%" h={64} r={14} />
        </View>
        <Skeleton h={120} r={14} style={{ marginTop: 20 }} />
      </Screen>
    );
  }

  const snooze = (o: Order) => {
    setOps(shop.id, (s) => ({ snoozed: { ...s.snoozed, [o.id]: Date.now() } }));
    toast(`#${o.token} stays here until your bank shows ${inr(o.total)}`, { tone: "info" });
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Headline size={30}>Money</Headline>
        <Chip>{`Today, ${dayChip.format(now)}`}</Chip>
      </View>
      <CountUp to={data.total} format={(n) => inr(Math.round(n))} size={56} lh={1} style={{ marginTop: 16 }} />
      <Muted size={14}>
        confirmed today, from {data.paid.length} {data.paid.length === 1 ? "order" : "orders"}
      </Muted>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Stat label="UPI to your bank">
          <CountUp to={data.upi} format={(n) => inr(Math.round(n))} size={24} />
        </Stat>
        <Stat label="Cash">
          <CountUp to={data.cash} format={(n) => inr(Math.round(n))} size={24} />
        </Stat>
      </View>
      <FeeCard fees={shop.fees} />

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 20 }}>
        <Headline size={20}>Waiting for your tap</Headline>
        <FlashOnChange value={data.waiting.length} style={{ borderRadius: 999 }}>
          <Chip tone={data.waiting.length ? "wait" : "ok"}>{String(data.waiting.length)}</Chip>
        </FlashOnChange>
      </View>
      <Muted size={13}>Tap Received when your bank or soundbox says the money came.</Muted>
      <LayoutAnimationConfig skipEntering>
        <View style={{ marginTop: 8 }}>
          {data.waiting.map((o, i) => (
            <Animated.View key={o.id} entering={reduce ? undefined : arrive.fromTop} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
              <View style={{ gap: 8, paddingVertical: 12, borderBottomWidth: i === data.waiting.length - 1 ? 0 : 1, borderBottomColor: color.rule }}>
                <Pressable
                  onPress={() => router.push(routes.business.order(o.id))}
                  accessibilityRole="link"
                  accessibilityLabel={`Order ${o.token}, ${o.customer}, ${inr(o.total)}`}
                >
                  <Text>
                    <Num size={18}>{inr(o.total)}</Num>{" "}
                    <Muted size={14}>
                      {o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "Online" : "Cash"}, #{o.token}
                    </Muted>
                  </Text>
                  <Text size={14} numberOfLines={2}>
                    {o.customer}, {o.method === "CASH" ? "at pickup" : time(o.createdAt)}
                    {ops.snoozed[o.id] ? <Muted size={14}>, checking again</Muted> : null}
                  </Text>
                </Pressable>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {o.method === "UPI" ? (
                    <>
                      <Button size="sm" tone="out" onPress={() => snooze(o)} style={{ flex: 1 }}>
                        Not yet
                      </Button>
                      <Button size="sm" haptic="none" onPress={() => receive(o, "UPI")} testID={`received-${o.token}`} style={{ flex: 1 }}>
                        Received
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" haptic="none" onPress={() => receive(o, "CASH")} testID={`cash-${o.token}`} style={{ flex: 1 }}>
                      Cash taken
                    </Button>
                  )}
                </View>
              </View>
            </Animated.View>
          ))}
          {!data.waiting.length && (
            <Muted size={14} style={{ paddingVertical: 12 }}>
              Nothing waiting. New UPI payments show here as they arrive.
            </Muted>
          )}
        </View>

        <Headline size={20} style={{ marginTop: 16 }}>
          Confirmed
        </Headline>
        <View>
          {shown.map((p, i) => (
            <Animated.View key={p.id} entering={reduce ? undefined : arrive.fromTop} layout={reduce ? undefined : arrive.layout}>
              <PaidRow payment={p} last={i === shown.length - 1} />
            </Animated.View>
          ))}
          {!data.paid.length && (
            <Muted size={14} style={{ paddingVertical: 8 }}>
              No money confirmed yet today
            </Muted>
          )}
          {data.paid.length > 6 && (
            <Text size={14} style={{ marginTop: 8 }}>
              <Act weight={600} onPress={() => setAll(!all)}>
                {all ? "Show fewer" : `Show all ${data.paid.length}`}
              </Act>
            </Text>
          )}
        </View>
      </LayoutAnimationConfig>

      <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Text size={14} style={{ flex: 1 }}>
          <Text size={14} weight={700}>
            At closing:
          </Text>{" "}
          match today&apos;s UPI against your bank statement in one screen.
        </Text>
        <Button size="sm" tone="out" onPress={() => router.push(routes.business.closeDay)}>
          Close day
        </Button>
      </Card>
      <Text size={14} style={{ marginTop: 12, marginBottom: 8 }}>
        <Act weight={600} onPress={() => router.push(routes.business.paymentsCheck)}>
          Payments to check
        </Act>
      </Text>
    </Screen>
  );
}

function PaidRow({ payment: p, last }: { payment: Payment; last: boolean }) {
  return (
    <Pressable
      onPress={() => router.push(routes.business.payment(p.id))}
      accessibilityRole="link"
      accessibilityLabel={`${inr(p.amount)}, #${p.token} ${p.payer}, ${p.method === "UPI" ? "UPI" : p.method === "ONLINE" ? "online payment" : "cash"}, ${time(p.at)}. Details`}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.rule,
        backgroundColor: pressed ? color.counter : "transparent",
      })}
    >
      <Num size={17} style={{ width: 76 }} numberOfLines={1}>
        {inr(p.amount)}
      </Num>
      <Text size={14} style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
        #{p.token} {p.payer}, {p.method === "UPI" ? "UPI" : p.method === "ONLINE" ? "online payment" : "cash"}
      </Text>
      <Muted size={14}>{time(p.at)}</Muted>
    </Pressable>
  );
}

import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import * as Linking from "expo-linking";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { isService, type OrderStatus } from "@shared/sync/model";
import { Act, arrive, Button, Card, Chip, color, Flash, haptic, Headline, Icon, Night, Num, Screen, Text, useReduceMotion, type ChipTone } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { linesList, stepsFor } from "@/screens/customer/data";
import { useOrder, useOrderToasts } from "@/screens/customer/hooks";
import { ButtonRow, LiveBadge, TitleBar } from "@/screens/customer/kit";
import { OrderGate, trackHeadline } from "@/screens/customer/order-parts";
import { stepWord } from "@/screens/customer/words";

/**
 * C12 Track: the live state on the night card, the steps with their times, payment, call and
 * receipt, cancel (until accepted), rate (when done) and report. Push taps for orders land here.
 * Bookings (salons, clinics) open C13 instead.
 */
export default function Track() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const { ready, order, shop, refused, missing } = useOrder(key);
  const reduce = useReduceMotion();
  useOrderToasts(order, shop);
  const status = order?.status;
  const last = useRef(status);
  useEffect(() => {
    if (status && last.current && status !== last.current && (status === "READY" || status === "ACCEPTED")) haptic.success();
    last.current = status;
  }, [status]);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;
  if (isService(shop.kind)) return <Redirect href={routes.customer.booking(key)} />;

  const h = trackHeadline(shop, order);
  const cancelled = order.status === "CANCELLED";
  const flow = stepsFor(shop.kind);
  const reached = new Map(order.steps.map((s) => [s.status, s.at]));
  const current = cancelled ? -1 : flow.indexOf(order.status);
  const rows: { status: OrderStatus; at: number | null; state: "done" | "now" | "next" | "bad" }[] = cancelled
    ? order.steps.map((s) => ({ status: s.status, at: s.at, state: s.status === "CANCELLED" ? "bad" : "done" }))
    : flow.map((s, i) => ({ status: s, at: reached.get(s) ?? null, state: i < current ? "done" : i === current ? "now" : "next" }));
  const chip: { tone: ChipTone; text: string } =
    order.pay === "COMPLETED"
      ? { tone: "ok", text: "Confirmed by shop" }
      : order.pay === "REFUNDED"
        ? { tone: "new", text: "Refunded" }
        : cancelled
          ? { tone: "plain", text: "Not paid" }
          : order.method === "UPI"
            ? { tone: "wait", text: "Waiting for the shop" }
            : { tone: "wait", text: "Pay at the counter" };
  const payWords = order.pay === "COMPLETED" ? (order.method === "UPI" ? "Paid by UPI" : order.method === "ONLINE" ? "Paid online" : "Paid in cash") : order.pay === "REFUNDED" ? (order.method === "ONLINE" ? "Refunded" : "Refunded by UPI") : cancelled ? "Nothing to pay" : "Pay at the counter";

  return (
    <Screen onRefresh={refresh}>
      <TitleBar title={`Order #${order.token}`} back={routes.customer.orders} label="Back to your orders" right={<LiveBadge />} />
      <Night style={{ borderRadius: 18, paddingVertical: 20, paddingHorizontal: 20, marginTop: 12, overflow: "hidden" }}>
        <Animated.View key={order.status} entering={FadeInDown.duration(320)} exiting={FadeOutUp.duration(200)} accessibilityLiveRegion="polite">
          <Headline size={34} color={cancelled ? "#FF8A8A" : color.signal}>
            {h.big}
          </Headline>
          <Text size={15} style={{ marginTop: 8 }}>
            {h.text}
          </Text>
        </Animated.View>
      </Night>
      <View style={{ marginTop: 20 }} accessibilityLabel="Order steps">
        {rows.map((r, i) => (
          <Animated.View key={r.status} layout={reduce ? undefined : arrive.layout} style={{ flexDirection: "row", gap: 16, alignItems: "center", paddingBottom: i === rows.length - 1 ? 0 : 14 }}>
            <StepMark state={r.state} />
            <Text weight={r.state === "now" || r.state === "bad" ? 700 : 400} muted={r.state === "next"} style={{ flex: 1 }}>
              {stepWord(shop.kind, r.status, order.type)}
            </Text>
            {r.at ? (
              <Num size={16} color={r.state === "now" ? color.ink : color.smoke}>
                {time(r.at)}
              </Num>
            ) : null}
          </Animated.View>
        ))}
      </View>
      <Card style={{ marginTop: 20, paddingVertical: 16, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text weight={600}>Payment</Text>
          <Flash id={order.id} style={{ borderRadius: 999 }}>
            <Chip tone={chip.tone}>{chip.text}</Chip>
          </Flash>
        </View>
        <Text size={14} muted style={{ marginTop: 8 }}>
          {linesList(order.lines, 4)}
        </Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
          <Text>{payWords}</Text>
          <Num size={18}>{inr(order.total)}</Num>
        </View>
        {order.pay === "PENDING" && !cancelled && (
          <Text size={15} style={{ marginTop: 8 }}>
            <Act weight={600} onPress={() => router.push(routes.customer.pay(key))}>
              Pay now by UPI
            </Act>
          </Text>
        )}
      </Card>
      <ButtonRow style={{ marginTop: 16 }}>
        <Button tone="out" icon="phone" style={{ flex: 1 }} full onPress={() => void Linking.openURL(`tel:+91${shop.phone}`)}>
          Call shop
        </Button>
        <Button tone="out" icon="doc" style={{ flex: 1 }} full onPress={() => router.push(routes.customer.receipt(key))}>
          Receipt
        </Button>
      </ButtonRow>
      <View style={{ gap: 12, alignItems: "center", marginTop: 20 }}>
        {order.status === "NEW" && (
          <Text size={15}>
            <Act weight={600} color={color.alert} onPress={() => router.push(routes.customer.cancel(key))}>
              Cancel order
            </Act>
          </Text>
        )}
        {order.status === "DELIVERED" && (
          <Text size={15}>
            <Act weight={600} onPress={() => router.push(routes.customer.rate(key))}>
              Rate your order
            </Act>
          </Text>
        )}
        <Text size={15}>
          <Act weight={600} onPress={() => router.push(routes.customer.report(key))}>
            Report a problem with this order
          </Act>
        </Text>
      </View>
    </Screen>
  );
}

function StepMark({ state }: { state: "done" | "now" | "next" | "bad" }) {
  if (state === "done" || state === "bad")
    return (
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: state === "done" ? color.leaf : color.alert, alignItems: "center", justifyContent: "center" }}>
        <Icon name={state === "done" ? "check" : "close"} size={14} color={color.paper} strokeWidth={3} />
      </View>
    );
  if (state === "now")
    return (
      <View style={{ width: 24, height: 24 }}>
        <View style={{ position: "absolute", left: -5, top: -5, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(30,201,38,.22)" }} />
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.signal }} />
      </View>
    );
  return <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: color.rule }} />;
}

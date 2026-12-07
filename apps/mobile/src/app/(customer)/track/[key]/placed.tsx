import { useEffect } from "react";
import { View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { router, useLocalSearchParams } from "expo-router";
import { time } from "@shared/sync/format";
import { Button, Clay, color, Flash, haptic, Headline, Icon, motion, Num, Panel, Screen, Slip, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { readyAtTime } from "@/screens/customer/data";
import { useOrder, useOrderToasts } from "@/screens/customer/hooks";
import { OrderGate, payLine } from "@/screens/customer/order-parts";
import { toggleSaved, useProfile } from "@/screens/customer/profile";
import { stepWord } from "@/screens/customer/words";

/** C11 Order sent: the one celebration. The token, its live state, how it's paid and when it's ready. */
export default function Placed() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const { ready, order, shop, refused, missing } = useOrder(key);
  const { profile } = useProfile();
  useOrderToasts(order, shop);
  const placed = Boolean(order);
  useEffect(() => {
    if (placed) haptic.success();
  }, [placed]);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;
  const accepted = order.status !== "NEW";
  const cancelled = order.status === "CANCELLED";
  const saved = profile.saved.includes(shop.id);
  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={() => router.replace(routes.customer.track(key))}>
            Track your order
          </Button>
          <Button tone="ghost" full onPress={() => router.replace(routes.customer.home)}>
            Back to shops
          </Button>
        </>
      }
    >
      <Animated.View entering={ZoomIn.duration(motion.t3).delay(100)} style={{ marginTop: -12, alignSelf: "flex-start" }}>
        <Clay name="party_popper" size={84} />
      </Animated.View>
      <Headline size={40} style={{ marginTop: 16 }}>
        Order sent
      </Headline>
      <Text size={17} style={{ marginTop: 8 }}>
        {shop.name} has your order. Show this token at the counter.
      </Text>
      <Slip style={{ marginTop: 24, paddingVertical: 20, paddingHorizontal: 20 }}>
        <Text size={14} weight={600} muted>
          Your token
        </Text>
        <Num size={96} lh={0.95} style={{ marginTop: 4 }} accessibilityLabel={`Token ${order.token}`}>
          {order.token}
        </Num>
        <View style={{ gap: 12, marginTop: 16 }} accessibilityLiveRegion="polite">
          <Flash id={order.id}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              {cancelled ? (
                <Icon name="close" size={18} color={color.alert} />
              ) : accepted ? (
                <Icon name="check" size={18} color={color.leaf} />
              ) : (
                <View style={{ width: 18, alignItems: "center" }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.pending, borderWidth: 3, borderColor: "rgba(138,90,0,.25)" }} />
                </View>
              )}
              <Text size={15} style={{ flex: 1 }}>
                {cancelled ? "Cancelled" : accepted ? stepWord(shop.kind, order.status, order.type) : "Waiting for the shop to accept"}
              </Text>
            </View>
          </Flash>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            {order.pay === "COMPLETED" ? (
              <Icon name="check" size={18} color={color.leaf} />
            ) : order.method === "UPI" && !cancelled ? (
              <View style={{ width: 18, alignItems: "center" }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.pending, borderWidth: 3, borderColor: "rgba(138,90,0,.25)" }} />
              </View>
            ) : (
              <Icon name="money" size={18} />
            )}
            <Text size={15} style={{ flex: 1 }}>
              {payLine(shop, order)}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Icon name="clock" size={18} />
            <Text size={15} style={{ flex: 1 }}>
              {order.slot ? `Ready at ${time(order.slot)}` : `Ready about ${readyAtTime(shop, order)}`}
            </Text>
          </View>
        </View>
      </Slip>
      {!saved && (
        <Panel style={{ marginTop: 20, paddingVertical: 16, paddingHorizontal: 16, flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Icon name="heart" size={22} />
          <Text size={14} style={{ flex: 1 }}>
            Save {shop.name} to order in one tap next time
          </Text>
          <Button
            tone="out"
            size="sm"
            onPress={() => {
              toggleSaved(shop.id);
              toast(`${shop.name} saved`, { tone: "ok" });
            }}
          >
            Add
          </Button>
        </Panel>
      )}
    </Screen>
  );
}

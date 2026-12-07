import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { inr, time } from "@shared/sync/format";
import type { Order, World } from "@shared/sync/model";
import { Button, Chip, color, FoodMark, Headline, Icon, motion, Num, Text, useReduceMotion } from "@/ui";
import { ordinal, payChip, typeWord } from "./live";

/**
 * B15 New order: the bell, who ordered what, Accept order and Decline with a reason. Night stage.
 * Used by the alert that rings over every screen (live-alerts.tsx) and by the B15 page.
 */
export function NewOrderBody({ order, world, onAccept, onDecline, fill = true }: { order: Order; world: World; onAccept: () => void; onDecline: () => void; fill?: boolean }) {
  const shop = world.shops[order.shopId];
  const visits = world.customers[order.customerId]?.orders ?? 1;
  const pay = payChip(order);
  const reduce = useReduceMotion();
  const rise = useSharedValue(0);
  const card = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }], opacity: 1 - rise.value / 24 }));
  useEffect(() => {
    if (reduce) return;
    rise.set(24);
    rise.set(withTiming(0, { duration: motion.t3, easing: motion.ease }));
  }, [order.id, reduce, rise]);

  return (
    <View style={{ flex: fill ? 1 : undefined }}>
      <View style={{ alignItems: "center" }}>
        <Bell />
        <Headline size={38} color={color.paper} style={{ marginTop: 28 }}>
          New order
        </Headline>
        <Text size={15} muted style={{ marginTop: 4 }}>
          {shop?.name}, {time(order.createdAt)}
        </Text>
      </View>
      <Animated.View style={[{ backgroundColor: color.paper, borderRadius: 18, padding: 16, marginTop: 24 }, card]}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Num size={40} lh={1} color={color.ink}>
            #{order.token}
          </Num>
          <Chip>{order.type === "PICKUP" ? "Pickup now" : typeWord(order.type)}</Chip>
        </View>
        <Text size={17} weight={600} color={color.ink} style={{ marginTop: 8 }}>
          {order.customer}{" "}
          <Text size={14} weight={400} color={color.smoke}>
            {visits > 1 ? `${ordinal(visits)} order` : "First order"}
          </Text>
        </Text>
        <View style={{ marginTop: 8, gap: 4 }}>
          {order.lines.map((line) => {
            const food = world.items[line.itemId]?.food;
            return (
              <View key={line.itemId} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {food ? <FoodMark food={food} /> : null}
                <Text size={15} color={color.ink} style={{ flex: 1 }}>
                  {line.name}
                </Text>
                <Num size={17} color={color.ink}>
                  ×{line.qty}
                </Num>
              </View>
            );
          })}
        </View>
        {order.note ? (
          <Text size={14} color={color.smoke} style={{ marginTop: 8 }}>
            Note: &ldquo;{order.note}&rdquo;
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: color.rule, marginTop: 12, paddingTop: 12 }}>
          <Chip tone={pay.tone}>{pay.text}</Chip>
          <Num size={24} color={color.ink}>
            {inr(order.total)}
          </Num>
        </View>
      </Animated.View>
      <View style={{ marginTop: fill ? "auto" : 20, paddingTop: 20, gap: 8 }}>
        <Button size="lg" full haptic="success" onPress={onAccept} testID="accept-new">
          Accept order
        </Button>
        <Button tone="out" full onPress={onDecline}>
          Decline with a reason
        </Button>
        <Text size={13} muted center>
          Rings for up to a minute until someone answers. Also on the counter screen.
        </Text>
      </View>
    </View>
  );
}

/** The ringing bell: a green disc in a quiet ring that breathes while the order waits; the bell rocks. Still with Reduce Motion. */
function Bell() {
  const reduce = useReduceMotion();
  const pulse = useSharedValue(0);
  const rock = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    pulse.set(withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) }), -1, true));
    rock.set(withRepeat(withSequence(withTiming(-12, { duration: 120 }), withTiming(12, { duration: 200 }), withTiming(0, { duration: 120 }), withTiming(0, { duration: 1000 })), -1));
  }, [reduce, pulse, rock]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.04 }] }));
  const bell = useAnimatedStyle(() => ({ transform: [{ rotate: `${rock.value}deg` }] }));
  return (
    <Animated.View style={[{ width: 120, height: 120, borderRadius: 60, backgroundColor: color.nightRaised, borderWidth: 1, borderColor: color.nightRule, alignItems: "center", justifyContent: "center" }, ring]}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.signal, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={bell}>
          <Icon name="bell" size={28} color={color.ink} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

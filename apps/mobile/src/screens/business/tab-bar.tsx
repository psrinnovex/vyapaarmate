import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import type { BottomTabBarProps } from "expo-router/tabs";
import { router } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { BUSINESS_TABS, color, Icon, motion, Num, TabBar, Text, useReduceMotion } from "@/ui";
import { useBusinessId, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { waitingCount } from "./orders";

/**
 * The kit's tab bar with two live extras: the number of new orders on the Orders tab (it pops
 * when one arrives, whichever tab is open) and, while changes wait to be sent, a pill above the
 * tabs that opens BA06.
 */
export function BusinessTabBar(props: BottomTabBarProps) {
  const shopId = useBusinessId();
  const { world, pending, status } = useSnapshot();
  const count = shopId ? waitingCount(world, shopId) : 0;
  const [width, setWidth] = useState(0);
  const slot = (width - 8) / BUSINESS_TABS.length;
  const orders = BUSINESS_TABS.findIndex((t) => t.name === "orders");
  const waiting = pending.length;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <TabBar {...props} tabs={BUSINESS_TABS} />
      {count > 0 && width > 0 && (
        <Badge count={count} style={{ position: "absolute", top: 2, left: 4 + slot * orders + slot / 2 + 6 }} />
      )}
      {waiting > 0 && status !== "live" && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${waiting} ${waiting === 1 ? "change" : "changes"} waiting to send`}
          onPress={() => router.push(routes.business.changesWaiting)}
          style={{ position: "absolute", bottom: "100%", alignSelf: "center", marginBottom: 8, flexDirection: "row", gap: 4, alignItems: "center", backgroundColor: color.pendingBg, borderRadius: 999, paddingHorizontal: 12, height: 32 }}
        >
          <Icon name="wifioff" size={16} color={color.pending} />
          <Text size={13} weight={600} color={color.pending}>
            {waiting} {waiting === 1 ? "change" : "changes"} waiting
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function Badge({ count, style }: { count: number; style: object }) {
  const reduce = useReduceMotion();
  const pop = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pop.set(withSequence(withTiming(1.2, { duration: motion.t1, easing: motion.ease }), withTiming(1, { duration: motion.t2, easing: motion.ease })));
  }, [count, reduce, pop]);
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLabel={`${count} new ${count === 1 ? "order" : "orders"}`}
      style={[{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: color.signal, borderWidth: 2, borderColor: color.paper, alignItems: "center", justifyContent: "center" }, style, scale]}
    >
      <Num size={12} lh={1} color={color.ink}>
        {count > 99 ? "99+" : count}
      </Num>
    </Animated.View>
  );
}

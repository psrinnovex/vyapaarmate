import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/tabs";
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from "react-native-reanimated";
import { haptic } from "./haptics";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { color, motion } from "./theme";

export interface TabSpec {
  /** The route file's name inside the (tabs) folder. */
  name: string;
  label: string;
  icon: IconName;
  /** A full-screen tab (the camera) hides the bar while it is open; it has its own Close. */
  hideBar?: boolean;
}

/** Customer app tabs (board CA06). */
export const CUSTOMER_TABS: TabSpec[] = [
  { name: "home", label: "Home", icon: "home" },
  { name: "search", label: "Search", icon: "search" },
  { name: "scan", label: "Scan", icon: "qr", hideBar: true },
  { name: "orders", label: "Orders", icon: "orders" },
  { name: "account", label: "Account", icon: "user" },
];

/** Business app tabs (board B14-counter-phone). */
export const BUSINESS_TABS: TabSpec[] = [
  { name: "counter", label: "Counter", icon: "store" },
  { name: "orders", label: "Orders", icon: "orders" },
  { name: "menu", label: "Menu", icon: "menu" },
  { name: "money", label: "Money", icon: "money" },
  { name: "more", label: "More", icon: "more" },
];

const BAR_TOP = 8;
const BAR_BOTTOM = 22;

/**
 * The app's tab bar (.tabbar): five tabs, a hairline on top, the active tab in black with a short
 * bar above it. Pass as `tabBar` to expo-router's Tabs. The keyboard simply covers it.
 */
export function TabBar({ state, navigation, tabs }: BottomTabBarProps & { tabs: TabSpec[] }) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(BAR_BOTTOM, insets.bottom);
  if (tabs.find((tab) => tab.name === state.routes[state.index]?.name)?.hideBar) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: color.rule, backgroundColor: color.paper, paddingTop: BAR_TOP, paddingHorizontal: 4, paddingBottom: bottom }}
    >
      {tabs.map((tab) => {
        const index = state.routes.findIndex((r) => r.name === tab.name);
        if (index < 0) return null;
        const route = state.routes[index];
        const on = state.index === index;
        return (
          <Tab
            key={tab.name}
            tab={tab}
            on={on}
            onPress={() => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!on && !event.defaultPrevented) {
                haptic.select();
                navigation.navigate(route.name, route.params);
              }
            }}
            onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
          />
        );
      })}
    </View>
  );
}

function Tab({ tab, on, onPress, onLongPress }: { tab: TabSpec; on: boolean; onPress: () => void; onLongPress: () => void }) {
  const reduce = useReducedMotion();
  const mark = useAnimatedStyle(() => ({ opacity: withTiming(on ? 1 : 0, { duration: reduce ? 0 : motion.t2 }), transform: [{ scaleX: withTiming(on ? 1 : 0.4, { duration: reduce ? 0 : motion.t2 }) }] }), [on, reduce]);
  const tint = on ? color.ink : color.smoke;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={tab.label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ flex: 1, alignItems: "center", gap: 2 }}
    >
      <Animated.View style={[{ position: "absolute", top: -9, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: color.ink }, mark]} />
      <Icon name={tab.icon} size={24} color={tint} />
      <Text size={12} weight={600} lh={1.5} color={tint}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

import { useEffect, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { router, type Href } from "expo-router";
import { Button, Clay, color, haptic, Headline, IconButton, LiveDot, motion, Num, Panel, radius, Skeleton, Text, useTheme, type ClayName } from "@/ui";
import { useSnapshot } from "@/sync";
import { routes } from "@/routes";

/**
 * Pieces the customer screens share (the website's screens/shop/parts/kit.tsx): the back-and-title
 * row, the quantity stepper, choice cards, the live badge, empty and loading states.
 */

/** Back where the screen came from, or to `fallback` when it was opened straight from a link. */
export function goBack(fallback: Href = routes.customer.home) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** The boards' header: back (44 px, nudged left), the title in headline type, and something on the right. */
export function TitleBar({ title, size = 26, right, back = routes.customer.home, onBack, label = "Back" }: { title?: string; size?: number; right?: ReactNode; back?: Href; onBack?: () => void; label?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }}>
      <IconButton name="back" label={label} color={theme.text} onPress={onBack ?? (() => goBack(back))} style={{ marginLeft: -10 }} />
      <Headline size={size} numberOfLines={1} style={{ flex: 1 }} color={theme.text}>
        {title ?? ""}
      </Headline>
      {right}
    </View>
  );
}

/** Quantity stepper drawn like the boards (black outline, − count +). The count pops as it changes. */
export function Stepper({ value, onChange, name, max = 50, size = "md" }: { value: number; onChange: (next: number) => void; name: string; max?: number; size?: "sm" | "md" | "lg" }) {
  const dims = { sm: { h: 36, w: 30, n: 18, f: 17 }, md: { h: 40, w: 36, n: 24, f: 18 }, lg: { h: 56, w: 48, n: 24, f: 22 } }[size];
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (!reduce) y.value = withSequence(withTiming(6, { duration: 0 }), withTiming(0, { duration: motion.t2, easing: motion.ease }));
  }, [value, reduce, y]);
  const count = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const step = (next: number) => {
    haptic.select();
    onChange(next);
  };
  const button = (sign: "−" | "+", next: number, label: string, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={{ top: 8, bottom: 8 }}
      onPress={() => step(next)}
      style={({ pressed }) => ({ width: dims.w, height: "100%", alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : pressed ? 0.5 : 1 })}
    >
      <Text size={size === "lg" ? 22 : 20} weight={700} lh={1}>
        {sign}
      </Text>
    </Pressable>
  );
  return (
    <View
      accessible={false}
      accessibilityLabel={`Quantity of ${name}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        height: dims.h,
        borderWidth: 2,
        borderColor: color.ink,
        borderRadius: size === "lg" ? radius.buttonLg : radius.control,
        backgroundColor: color.paper,
        flexShrink: 0,
      }}
    >
      {button("−", value - 1, value === 1 ? `Remove ${name}` : `One less ${name}`)}
      <Animated.View style={[{ width: dims.n, alignItems: "center" }, count]} accessibilityLiveRegion="polite">
        <Num size={dims.f}>{value}</Num>
      </Animated.View>
      {button("+", value + 1, `One more ${name}`, value >= max)}
    </View>
  );
}

/** The boards' choice cards: the chosen one a black-outlined slip with a filled dot, the others plain cards. */
export function Choices<T extends string>({
  options,
  value,
  onChange,
  label,
  multiple,
  style,
  gap = 8,
}: {
  options: { value: T; title: ReactNode; sub?: ReactNode; disabled?: boolean }[];
  value: T | T[] | null;
  onChange: (value: T) => void;
  label: string;
  multiple?: boolean;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}) {
  const chosen = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View accessibilityRole={multiple ? undefined : "radiogroup"} accessibilityLabel={label} style={[{ gap }, style]}>
      {options.map((o) => {
        const on = chosen(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole={multiple ? "checkbox" : "radio"}
            accessibilityState={{ checked: on, disabled: o.disabled }}
            disabled={o.disabled}
            onPress={() => {
              haptic.select();
              onChange(o.value);
            }}
            style={({ pressed }) => ({
              paddingVertical: 12,
              paddingHorizontal: 16,
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              borderRadius: radius.card,
              borderWidth: on ? 2 : 1,
              borderColor: on || pressed ? color.ink : color.rule,
              margin: on ? 0 : 1,
              backgroundColor: color.paper,
              opacity: o.disabled ? 0.5 : 1,
              transform: [{ scale: pressed ? 0.99 : 1 }],
            })}
          >
            <Dot on={on} />
            <View style={{ flex: 1 }}>
              {o.sub ? (
                <>
                  <Text weight={700} lh={1.35}>
                    {o.title}
                  </Text>
                  <Text size={14} muted lh={1.4}>
                    {o.sub}
                  </Text>
                </>
              ) : (
                <Text lh={1.35}>{o.title}</Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The round mark of a choice card (the boards draw it round for one or many). */
function Dot({ on }: { on: boolean }) {
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? color.ink : color.stone, alignItems: "center", justifyContent: "center" }}>
      {on && <Animated.View entering={FadeIn.duration(motion.t1)} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.ink }} />}
    </View>
  );
}

/** "Live" with the soundbox ring, or what the connection is doing right now. */
export function LiveBadge() {
  const { status } = useSnapshot();
  const theme = useTheme();
  const text = status === "live" ? "Live" : status === "offline" ? "Offline, saved" : status === "syncing" ? "Syncing" : "Connecting";
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <LiveDot size={9} state={status === "live" ? "live" : status === "syncing" ? "syncing" : "offline"} />
      <Text size={13} weight={600} color={theme.text}>
        {text}
      </Text>
    </View>
  );
}

/** Nothing to show: a clay icon, what happened, and the way on. */
export function Empty({
  title,
  text,
  action = "Find a shop",
  href = routes.customer.home,
  clay = "shopping_cart",
  onPress,
}: {
  title: string;
  text: string;
  action?: string;
  href?: Href;
  clay?: ClayName;
  onPress?: () => void;
}) {
  return (
    <Animated.View entering={FadeInDown.duration(motion.t3)} style={{ marginTop: 24 }}>
      <Clay name={clay} size={72} />
      <Headline size={30} style={{ marginTop: 16 }}>
        {title}
      </Headline>
      <Text style={{ marginTop: 8 }}>{text}</Text>
      <Button size="lg" full style={{ marginTop: 20 }} onPress={onPress ?? (() => router.replace(href))}>
        {action}
      </Button>
    </Animated.View>
  );
}

/** Loading: grey blocks where the page will be. */
export function Loading({ night }: { night?: boolean }) {
  const bg = night ? { backgroundColor: color.nightRaised } : undefined;
  return (
    <Animated.View exiting={FadeOutUp.duration(motion.t1)} style={{ gap: 12, marginTop: 20 }} accessibilityLabel="Loading" accessibilityRole="progressbar">
      <Skeleton h={30} w={200} style={bg} />
      <Skeleton h={140} style={bg} />
      <Skeleton h={160} style={bg} />
    </Animated.View>
  );
}

/** A label and its value on one line (receipts, payment details). */
export function KeyValue({ k, v, size = 15, style }: { k: ReactNode; v: ReactNode; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }, style]}>
      {typeof k === "string" ? (
        <Text size={size} muted>
          {k}
        </Text>
      ) : (
        k
      )}
      <View style={{ flexShrink: 1, alignItems: "flex-end" }}>
        {typeof v === "string" ? (
          <Text size={size} style={{ textAlign: "right" }}>
            {v}
          </Text>
        ) : (
          v
        )}
      </View>
    </View>
  );
}

/** Two or more buttons in a row, sharing the width. */
export function ButtonRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", gap: 8 }, style]}>{children}</View>;
}

/** The cart bar: a primary button with words on the left and the action on the right ("2 items, ₹160 · View cart"). */
export function BarButton({ left, right, onPress, accessibilityLabel }: { left: ReactNode; right: string; onPress: () => void; accessibilityLabel: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        height: 52,
        borderRadius: radius.buttonLg,
        backgroundColor: pressed ? color.signalPressed : color.signal,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 24,
        borderBottomWidth: 2,
        borderBottomColor: "rgba(0,0,0,0.18)",
        transform: [{ translateY: pressed ? 2 : 0 }],
      })}
    >
      <Text variant="label" size={18} lh={1} color={color.ink}>
        {left}
      </Text>
      <Text variant="label" size={18} lh={1} color={color.ink}>
        {right}
      </Text>
    </Pressable>
  );
}

/** What a customer can look for from Home and Search: a kind of shop, or (tea) dishes by name. */
export const NEEDS: { label: string; clay: ClayName; kind?: string; q?: string }[] = [
  { label: "Tiffins", clay: "steaming_bowl", kind: "tiffin" },
  { label: "Bakery", clay: "shortcake", kind: "bakery" },
  { label: "Kirana", clay: "shopping_cart", kind: "kirana" },
  { label: "Salons", clay: "barber_pole", kind: "salon" },
  { label: "Clinics", clay: "stethoscope", kind: "clinic" },
  { label: "Tea", clay: "hot_beverage", q: "tea" },
];

/** Home's "What do you need?" tiles, three to a row, the same on Search. */
export function NeedTiles({ onPick, style }: { onPick: (need: (typeof NEEDS)[number]) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      {[NEEDS.slice(0, 3), NEEDS.slice(3)].map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 8 }}>
          {row.map((need) => (
            <Panel key={need.label} onPress={() => onPick(need)} accessibilityLabel={need.label} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10, paddingHorizontal: 8, paddingBottom: 8 }}>
              <Clay name={need.clay} size={38} />
              <Text size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {need.label}
              </Text>
            </Panel>
          ))}
        </View>
      ))}
    </View>
  );
}

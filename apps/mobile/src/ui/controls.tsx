import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { haptic } from "./haptics";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { color, motion, radius, useTheme } from "./theme";

/**
 * A segmented choice (Phone code | Email). The white thumb springs to the chosen item.
 * Controlled with `index`, or uncontrolled with `defaultIndex`.
 */
export function Seg({
  items,
  index,
  defaultIndex = 0,
  onChange,
  label,
  style,
}: {
  items: string[];
  index?: number;
  defaultIndex?: number;
  onChange?: (index: number) => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const [inner, setInner] = useState(defaultIndex);
  const value = index ?? inner;
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const reduce = useReducedMotion();
  const cell = width ? (width - 8) / items.length : 0;
  useEffect(() => {
    x.value = reduce ? value * cell : withSpring(value * cell, motion.spring);
  }, [value, cell, reduce, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ flexDirection: "row", padding: 4, borderRadius: 10, backgroundColor: theme.night ? color.nightRaised : color.counter }, style]}
    >
      {cell > 0 && <Animated.View style={[{ position: "absolute", top: 4, bottom: 4, left: 4, width: cell, borderRadius: 7, backgroundColor: theme.night ? "#262D25" : color.paper }, thumb]} />}
      {items.map((item, i) => (
        <Pressable
          key={item}
          accessibilityRole="radio"
          accessibilityState={{ checked: i === value }}
          onPress={() => {
            if (i === value) return;
            haptic.select();
            setInner(i);
            onChange?.(i);
          }}
          style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 7, alignItems: "center", backgroundColor: cell ? "transparent" : i === value ? color.paper : "transparent" }}
        >
          <Text size={15} weight={i === value ? 700 : 600} muted={i !== value} lh={1.5}>
            {item}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** On/off switch (.sw). The knob springs across; a light tick answers the change. */
export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange?: (on: boolean) => void; label: string; disabled?: boolean }) {
  const x = useSharedValue(on ? 20 : 0);
  const reduce = useReducedMotion();
  useEffect(() => {
    x.value = reduce ? (on ? 20 : 0) : withSpring(on ? 20 : 0, motion.spring);
  }, [on, reduce, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        haptic.select();
        onChange?.(!on);
      }}
      style={{
        width: 48,
        height: 28,
        borderRadius: radius.round,
        borderWidth: 2,
        borderColor: on ? color.ink : color.stone,
        backgroundColor: on ? color.signal : color.counter,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Animated.View style={[{ position: "absolute", top: 2, left: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: on ? color.ink : color.smoke }, knob]} />
    </Pressable>
  );
}

/** A tick box with its words (.tick). */
export function Tick({ on, onChange, children, style }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const pop = useSharedValue(1);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (on && !reduce) pop.value = withSequence(withTiming(0.85, { duration: 0 }), withSpring(1, motion.spring));
  }, [on, reduce, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic.select();
        onChange(!on);
      }}
      style={[{ flexDirection: "row", gap: 12, alignItems: "flex-start" }, style]}
    >
      <View style={{ width: 20, height: 20, marginTop: 1, borderRadius: 4, borderWidth: 2, borderColor: on ? color.leaf : color.smoke, backgroundColor: on ? color.leaf : color.paper, alignItems: "center", justifyContent: "center" }}>
        {on && (
          <Animated.View style={popStyle}>
            <Icon name="check" size={14} strokeWidth={3} color={color.paper} />
          </Animated.View>
        )}
      </View>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Text size={15} lh={1.4}>{children}</Text> : children}</View>
    </Pressable>
  );
}

export type ChipTone = "plain" | "new" | "wait" | "ok" | "bad" | "ink";

const CHIP: Record<ChipTone, { bg: string; fg: string }> = {
  plain: { bg: color.counter, fg: color.ink },
  new: { bg: color.infoBg, fg: color.info },
  wait: { bg: color.pendingBg, fg: color.pending },
  ok: { bg: color.doneBg, fg: color.done },
  bad: { bg: color.alertBg, fg: color.alert },
  ink: { bg: color.ink, fg: color.paper },
};

/**
 * A state chip. Always says the state in words (colour is never the only sign):
 * new (blue), wait (amber), ok (green), bad (red), ink, plain.
 */
export function Chip({ tone = "plain", fill, children, icon, height = 28, size = 13, style }: { tone?: ChipTone; /** Own colours (a staff role's), in place of the tone's */ fill?: { bg: string; fg: string }; children: ReactNode; icon?: IconName; height?: number; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = fill ?? CHIP[tone];
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 6, height, paddingHorizontal: 10, borderRadius: radius.round, backgroundColor: c.bg, alignSelf: "flex-start" }, style]}>
      {icon && <Icon name={icon} size={size + 1} color={c.fg} />}
      <Text size={size} weight={600} lh={1} color={c.fg} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** A row of filter chips; one is on (black) at a time. Scrolls sideways when it doesn't fit. */
export function ChipFilter({
  items,
  index,
  defaultIndex = 0,
  onChange,
  label = "Filter",
  style,
}: {
  items: { label: string; tone?: ChipTone }[];
  index?: number;
  defaultIndex?: number;
  onChange?: (index: number) => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [inner, setInner] = useState(defaultIndex);
  const value = index ?? inner;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="toolbar" accessibilityLabel={label} style={[{ flexGrow: 0 }, style]} contentContainerStyle={{ gap: 8 }}>
      {items.map((item, i) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          accessibilityState={{ selected: i === value }}
          onPress={() => {
            haptic.select();
            setInner(i);
            onChange?.(i);
          }}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
        >
          <Chip tone={i === value ? "ink" : item.tone ?? "plain"}>{item.label}</Chip>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** The veg, non-veg and egg mark on menus (.veg, .nonveg, .egg): green dot, red triangle, and the red triangle for egg (FSSAI counts egg as non-veg). */
export function FoodMark({ food }: { food: "VEG" | "NON_VEG" | "EGG" }) {
  const veg = food === "VEG";
  const tint = veg ? color.veg : food === "EGG" ? color.egg : color.nonVeg;
  return (
    <View
      accessible
      accessibilityLabel={veg ? "Veg" : food === "EGG" ? "Contains egg" : "Non-veg"}
      style={{ width: 16, height: 16, borderWidth: 1.5, borderColor: tint, borderRadius: 3, alignItems: "center", justifyContent: "center" }}
    >
      {veg ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} />
      ) : (
        <View style={{ width: 0, height: 0, borderLeftWidth: 4.5, borderRightWidth: 4.5, borderBottomWidth: 8, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: tint }} />
      )}
    </View>
  );
}

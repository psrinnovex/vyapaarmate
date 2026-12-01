import { type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { haptic, type HapticKind } from "./haptics";
import { Icon, type IconName } from "./icon";
import { Spinner } from "./motion";
import { Text } from "./text";
import { color, motion, radius, useTheme } from "./theme";

export type ButtonTone = "signal" | "ink" | "out" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const SIZES: Record<ButtonSize, { height: number; pad: number; font: number; radius: number }> = {
  sm: { height: 40, pad: 14, font: 15, radius: radius.control },
  md: { height: 48, pad: 20, font: 16, radius: radius.button },
  lg: { height: 52, pad: 24, font: 18, radius: radius.buttonLg },
};

/**
 * The design's button (.btn): signal (primary, black text), ink, out (black outline; white on
 * the night stage), ghost, danger. Presses down 2px, answers with a light tap (or `haptic`),
 * shows a spinner while `busy`.
 */
export function Button({
  children,
  onPress,
  tone = "signal",
  size = "md",
  busy = false,
  disabled = false,
  full = false,
  icon,
  haptic: feel = "tap",
  accessibilityLabel,
  testID,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  tone?: ButtonTone;
  size?: ButtonSize;
  busy?: boolean;
  disabled?: boolean;
  /** Full width. */
  full?: boolean;
  icon?: IconName;
  haptic?: HapticKind;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const s = SIZES[size];
  const down = useSharedValue(0);
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: down.value * 2 }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 1 - down.value }));
  const fg = tone === "signal" ? color.ink : tone === "ink" || tone === "danger" ? color.paper : theme.text;
  const bg = tone === "signal" ? color.signal : tone === "ink" ? (theme.night ? color.paper : color.ink) : tone === "danger" ? color.alert : "transparent";
  const text = tone === "ink" && theme.night ? color.ink : fg;
  const inactive = disabled || busy;

  return (
    <Pressable
      onPress={() => {
        if (inactive) return;
        if (feel !== "none") haptic[feel]();
        onPress?.();
      }}
      onPressIn={() => {
        if (!inactive) down.value = withTiming(1, { duration: motion.t1, easing: motion.ease });
      }}
      onPressOut={() => {
        down.value = withTiming(0, { duration: motion.t1, easing: motion.ease });
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy }}
      testID={testID}
      hitSlop={size === "sm" ? 4 : 0}
      style={[{ alignSelf: full ? "stretch" : "flex-start", opacity: disabled ? 0.45 : 1 }, style]}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            {
              minHeight: s.height,
              paddingHorizontal: s.pad,
              borderRadius: s.radius,
              backgroundColor: pressed && !inactive ? pressedBg(tone, theme.night) : bg,
              borderWidth: tone === "out" ? 2 : 0,
              borderColor: theme.night ? "rgba(255,255,255,0.8)" : color.ink,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              overflow: "hidden",
            },
            lift,
          ]}
        >
          {icon && <Icon name={icon} size={s.font + 1} color={text} />}
          <Text variant="label" size={s.font} lh={1} color={text} numberOfLines={1}>
            {children}
          </Text>
          {busy && <Spinner color={text} />}
          {tone === "signal" && <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: "rgba(0,0,0,0.18)" }, shade]} />}
        </Animated.View>
      )}
    </Pressable>
  );
}

function pressedBg(tone: ButtonTone, night: boolean) {
  switch (tone) {
    case "signal":
      return color.signalPressed;
    case "ink":
      return night ? "#E6E8E4" : "#1C211B";
    case "danger":
      return color.alertPressed;
    default:
      return night ? "rgba(255,255,255,0.1)" : color.counter;
  }
}

/**
 * A text action (.act / a link that does something here): underlined, inline inside Text or on its
 * own. Use for "Change it", "Send again", "Forgot password?".
 */
export function Act({
  children,
  onPress,
  weight = 600,
  size,
  underline = true,
  color: tint,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress: () => void;
  weight?: 400 | 500 | 600 | 700;
  size?: number;
  underline?: boolean;
  color?: string;
  accessibilityLabel?: string;
}) {
  return (
    <Text
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      suppressHighlighting={false}
      weight={weight}
      size={size}
      color={tint}
      style={underline ? { textDecorationLine: "underline" } : undefined}
    >
      {children}
    </Text>
  );
}

/** A square icon button (back, close, more): 44 px target. */
export function IconButton({
  name,
  label,
  onPress,
  size = 22,
  style,
  color: tint,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
  color?: string;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.control, opacity: pressed ? 0.6 : 1 }, style]}
    >
      <View pointerEvents="none">
        <Icon name={name} size={size} color={tint} />
      </View>
    </Pressable>
  );
}

import { useEffect, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { haptic } from "./haptics";
import { Icon } from "./icon";
import { Muted, Text } from "./text";
import { color, font, night as nightTheme, radius, ThemeContext, useTheme } from "./theme";

type Box = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Makes it tappable. Read as a link (it goes somewhere) unless `role="button"`. */
  onPress?: () => void;
  role?: "link" | "button";
  accessibilityLabel?: string;
  testID?: string;
};

function Surface({ base, pressedBorder, children, style, onPress, role = "link", accessibilityLabel, testID }: Box & { base: ViewStyle; pressedBorder?: string }) {
  if (!onPress) {
    return (
      <View style={[base, style]} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [base, style, pressed && { transform: [{ scale: 0.99 }], ...(pressedBorder ? { borderColor: pressedBorder } : null) }]}
    >
      {children}
    </Pressable>
  );
}

/** A card (.card): white, hairline border, 14 px corners. Tappable with `onPress`. */
export function Card(props: Box) {
  const theme = useTheme();
  return <Surface {...props} base={{ borderWidth: 1, borderColor: theme.rule, borderRadius: radius.card, backgroundColor: theme.bg }} pressedBorder={theme.text} />;
}

/** A slip (.slip): the order ticket, 2 px black border, 14 px corners. */
export function Slip(props: Box) {
  const theme = useTheme();
  return <Surface {...props} base={{ borderWidth: 2, borderColor: theme.text, borderRadius: radius.card, backgroundColor: theme.bg }} />;
}

/** A panel (.panel): counter-grey surface, 14 px corners, no border. */
export function Panel(props: Box) {
  const theme = useTheme();
  return <Surface {...props} base={{ backgroundColor: theme.night ? color.nightRaised : color.counter, borderRadius: radius.card }} />;
}

/**
 * The night stage (.night): black, white text, green as signal. Everything inside reads the night
 * palette. One per screen (a live card, the payment banner, a splash).
 */
export function Night(props: Box) {
  return (
    <ThemeContext.Provider value={nightTheme}>
      <Surface {...props} base={{ backgroundColor: color.ink, borderRadius: radius.card }} />
    </ThemeContext.Provider>
  );
}

/** A raised block on the night stage (.raised). */
export function Raised(props: Box) {
  return <Surface {...props} base={{ backgroundColor: color.nightRaised, borderRadius: radius.card }} />;
}

/** A hairline rule (.rule). */
export function Rule({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[{ height: 1, backgroundColor: theme.rule }, style]} />;
}

/** A list of rows; each Row draws the hairline under itself unless `divider={false}` (the last one). */
export function Rows({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}

/**
 * A data row: something on the left (a token, an icon), a title and an optional line under it,
 * something on the right (a chip, an amount). Tappable rows show a chevron unless `chevron={false}`.
 */
export function Row({
  left,
  title,
  sub,
  right,
  onPress,
  divider = true,
  chevron,
  pad = 8,
  role = "link",
  style,
  accessibilityLabel,
}: {
  left?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
  chevron?: boolean;
  pad?: number;
  /** Tappable rows read as links unless `role="button"`. */
  role?: "link" | "button";
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? <Text numberOfLines={1}>{title}</Text> : title}
        {typeof sub === "string" ? (
          <Muted size={14} numberOfLines={2}>
            {sub}
          </Muted>
        ) : (
          sub
        )}
      </View>
      {right}
      {onPress && chevron !== false && <Icon name="back" size={18} color={theme.muted} style={{ transform: [{ rotate: "180deg" }] }} />}
    </>
  );
  const base: ViewStyle = { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: pad, borderBottomWidth: divider ? 1 : 0, borderBottomColor: theme.rule };
  if (!onPress) return <View style={[base, style]}>{body}</View>;
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, style, pressed && { backgroundColor: theme.night ? color.nightRaised : color.counter }]}
    >
      {body}
    </Pressable>
  );
}

/** A grey placeholder that breathes while data loads (still with Reduce Motion). */
export function Skeleton({ w = "100%", h = 20, r = radius.control, style }: { w?: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!reduce) pulse.value = withRepeat(withTiming(0.5, { duration: 900 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);
  const breathe = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <Animated.View accessibilityLabel="Loading" style={[{ width: w, height: h, borderRadius: r, backgroundColor: theme.night ? color.nightRaised : color.counter }, breathe, style]} />;
}

const SCRIPT_FONT = { te: font.te, kn: font.kn, hi: font.hi } as const;

/**
 * The black bilingual shop signboard (.board): the local-script name in green above the English
 * name in white. Pass the shop row, or `local`, `name` and `script`. In a row it gives up width to
 * the controls beside it, and a long name wraps to a second line before it is cut.
 */
export function ShopBoard({
  shop,
  local,
  name,
  script,
  size = 15,
  localSize,
  style,
}: {
  shop?: { local: string; name: string; script: "te" | "kn" | "hi" } | null;
  local?: string;
  name?: string;
  script?: "te" | "kn" | "hi";
  /** English name size (14 to 15 in lists and headers). */
  size?: number;
  localSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const l = shop?.local ?? local ?? "";
  const n = shop?.name ?? name ?? "";
  const s = shop?.script ?? script ?? "te";
  return (
    <View
      accessible
      accessibilityLabel={n}
      style={[{ alignSelf: "flex-start", flexShrink: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: color.ink }, style]}
    >
      {l ? (
        <Text color={color.signal} size={localSize ?? size} lh={1.15} style={{ fontFamily: SCRIPT_FONT[s] }} numberOfLines={2}>
          {l}
        </Text>
      ) : null}
      <Text color={color.paper} size={size} lh={1} style={{ fontFamily: font.sign }} numberOfLines={2}>
        {n}
      </Text>
    </View>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeOut,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSnapshot } from "@shared/sync/react";
import { Text, type TextProps } from "./text";
import { color, motion } from "./theme";

/** True when the phone asks for less motion: show end states, no loops. */
export const useReduceMotion = useReducedMotion;

const { stiffness, damping } = motion.spring;

/** Motion presets for Reanimated `entering` / `exiting` / `layout`. All respect Reduce Motion. */
export const arrive = {
  /** Something new arriving at the top of a list (a new order). */
  fromTop: FadeInDown.springify().stiffness(stiffness).damping(damping),
  /** A row joining a list from the side. */
  fromLeft: FadeInLeft.springify().stiffness(stiffness).damping(damping),
  /** A plain fade for things that appear in place. */
  fade: FadeIn.duration(motion.t2),
  /** Leaving: a quick fade. */
  leave: FadeOut.duration(motion.t2),
  /** Neighbours slide to their new places. */
  layout: LinearTransition.springify().stiffness(stiffness).damping(damping),
};

/**
 * A list item that springs in when it arrives, fades out when it leaves, and slides when others
 * move. Use for live lists (orders, payments, messages), not for every section.
 */
export function Arrive({ children, from = "top", style }: { children: ReactNode; from?: "top" | "left" | "fade"; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const entering = from === "left" ? arrive.fromLeft : from === "fade" ? arrive.fade : arrive.fromTop;
  return (
    <Animated.View entering={reduce ? undefined : entering} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout} style={style}>
      {children}
    </Animated.View>
  );
}

/** Rises in once when it mounts (600 ms, ease-out). For things that arrive: counts, live cards. */
export function Reveal({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.duration(motion.t4).delay(delay).easing(motion.ease).withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })} style={style}>
      {children}
    </Animated.View>
  );
}

/** The live dot with its soundwave rings. "syncing" turns the ring; "offline" is a still grey dot. */
export function LiveDot({ size = 10, state = "live", style }: { size?: number; state?: "live" | "syncing" | "offline"; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const a = useSharedValue(0);
  const b = useSharedValue(0);
  const spin = useSharedValue(0);
  const live = state === "live" && !reduce;
  useEffect(() => {
    if (live) {
      const loop = () => withRepeat(withTiming(1, { duration: 1800, easing: motion.ease }), -1, false);
      a.value = loop();
      b.value = withDelay(900, loop());
    }
    if (state === "syncing" && !reduce) spin.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false);
    return () => {
      cancelAnimation(a);
      cancelAnimation(b);
      cancelAnimation(spin);
      a.value = 0;
      b.value = 0;
      spin.value = 0;
    };
  }, [live, state, reduce, a, b, spin]);
  const ringA = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - a.value), transform: [{ scale: 1 + 1.6 * a.value }] }));
  const ringB = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - b.value), transform: [{ scale: 1 + 1.6 * b.value }] }));
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const fill = state === "offline" ? color.stone : color.signal;
  const dot: ViewStyle = { position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: fill };
  const halo = (grow: number, alpha: number): ViewStyle => ({
    position: "absolute",
    width: size + grow * 2,
    height: size + grow * 2,
    borderRadius: size,
    backgroundColor: `rgba(30,201,38,${alpha})`,
  });
  const box = size + 16;
  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center", overflow: "visible" }, style]} accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <View style={{ position: "absolute", width: box, height: box, alignItems: "center", justifyContent: "center" }}>
        {state !== "offline" && <View style={halo(8, 0.1)} />}
        {state !== "offline" && <View style={halo(4, 0.22)} />}
        {live && <Animated.View style={[dot, ringA]} />}
        {live && <Animated.View style={[dot, ringB]} />}
        {state === "syncing" && (
          <Animated.View style={[{ position: "absolute", width: size + 8, height: size + 8, borderRadius: size, borderWidth: 2, borderColor: color.signal, borderRightColor: "transparent" }, turn]} />
        )}
        <View style={dot} />
      </View>
    </View>
  );
}

function useWash(trigger: unknown, enabled: boolean) {
  const reduce = useReducedMotion();
  const wash = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (!enabled) return;
    }
    if (!enabled || reduce) return;
    wash.value = withSequence(withTiming(1, { duration: 0 }), withTiming(0, { duration: 900, easing: Easing.out(Easing.quad) }));
  }, [trigger, enabled, reduce, wash]);
  return useAnimatedStyle(() => ({ backgroundColor: washColor(wash.value) }));
}

/**
 * The wash colour at strength k (1 full, 0 clear). interpolateColor rounds the alpha: near the end of
 * the fade a plain template prints it as 1.58e-7, which Reanimated cannot read and Android crashes on.
 */
export function washColor(k: number) {
  "worklet";
  return interpolateColor(k, [0, 1], ["rgba(30,201,38,0)", "rgba(30,201,38,0.28)"]);
}

/**
 * Wraps a value that another device just changed (by row id, from the sync engine's flashes),
 * washing it green once. Wraps a block; put an inline number in its own Text inside.
 */
export function Flash({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const at = useSnapshot().flashes[id];
  const wash = useWash(at, Boolean(at));
  return <Animated.View style={[{ borderRadius: 4 }, style, wash]}>{children}</Animated.View>;
}

/** Washes its children green once each time `value` changes (own changes and other devices'). */
export function FlashOnChange({ value, children, style }: { value: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const wash = useWash(value, true);
  return <Animated.View style={[{ borderRadius: 4 }, style, wash]}>{children}</Animated.View>;
}

/**
 * A number that counts to its new value instead of jumping (600 ms), then washes green.
 * `from` sets where the first count starts (0 to count up on arrival); by default it starts settled.
 */
export function CountUp({
  to,
  from,
  format = (n) => Math.round(n).toLocaleString("en-IN"),
  ms = motion.t4,
  flash = true,
  style,
  ...text
}: { to: number; from?: number; format?: (n: number) => string; ms?: number; flash?: boolean; style?: StyleProp<TextStyle> } & Omit<TextProps, "children">) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(from ?? to);
  const current = useRef(from ?? to);
  useEffect(() => {
    const start = current.current;
    if (start === to) return;
    if (reduce) {
      current.current = to;
      const t = setTimeout(() => setShown(to), 0);
      return () => clearTimeout(t);
    }
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      const v = start + (to - start) * (1 - Math.pow(1 - k, 3));
      current.current = v;
      setShown(k < 1 ? v : to);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Frames can stop (a hidden tab, a busy thread): always land on the real value.
    const land = setTimeout(() => {
      cancelAnimationFrame(raf);
      current.current = to;
      setShown(to);
    }, ms + 50);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(land);
    };
  }, [to, ms, reduce]);
  const body = (
    <Text variant="num" {...text} style={style}>
      {format(shown)}
    </Text>
  );
  return flash ? (
    <FlashOnChange value={to} style={{ alignSelf: "flex-start" }}>
      {body}
    </FlashOnChange>
  ) : (
    body
  );
}

/** The busy spinner (16 px ring, a quarter open, turning). */
export function Spinner({ size = 16, color: tint = color.ink }: { size?: number; color?: string }) {
  const reduce = useReducedMotion();
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(withTiming(1, { duration: reduce ? 1400 : 700, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(spin);
  }, [spin, reduce]);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  return (
    <Animated.View
      accessibilityRole="progressbar"
      style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: tint, borderRightColor: "transparent" }, turn]}
    />
  );
}

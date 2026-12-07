import { useEffect, useMemo, useState, type ReactNode } from "react";
import { View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Button, Chip, color, Headline, Icon, IconButton, motion, Muted, Panel, radius, Text, toast, useReduceMotion } from "@/ui";
import { useBusinessId, useClock, useSnapshot } from "@/sync";
import { goBack } from "@/screens/business/parts";
import { pastDays, type Scope } from "./engine";
import { useMitra } from "./store";

/** Everything a Mitra screen reads: the shop, its rows, the time, this phone's Mitra state and the earlier days. */
export function useMitraData() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(60_000);
  const mitra = useMitra(shopId);
  const shop = shopId ? world.shops[shopId] : undefined;
  const scope = useMemo<Scope | null>(() => (shopId ? { world, shopId, now, since: mitra.since } : null), [world, shopId, now, mitra.since]);
  const days = useMemo(() => (scope ? pastDays(scope) : []), [scope]);
  return { shopId, shop, world, ready: ready && Boolean(shop), now, mitra, scope, days };
}

/** Back, the title (26 px) and something on the right (a chip), as on every Mitra board. */
export function MitraHead({ title, right, backTo, onBack }: { title: string; right?: ReactNode; backTo: string; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <IconButton name="back" label="Back" onPress={() => (onBack ? onBack() : goBack(backTo))} style={{ marginLeft: -12 }} />
      <Headline size={26} style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
        {title}
      </Headline>
      {right ? <View style={{ alignSelf: "center" }}>{right}</View> : null}
    </View>
  );
}

/** The black "Mitra" chip with green words. */
export function MitraChip({ children = "Mitra" }: { children?: string }) {
  return (
    <View style={{ height: 28, paddingHorizontal: 12, borderRadius: radius.round, backgroundColor: color.ink, justifyContent: "center" }}>
      <Text size={13} weight={600} lh={1} color={color.signal}>
        {children}
      </Text>
    </View>
  );
}

/** A section title inside a screen (16 px, 600). */
export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text weight={600} style={style}>
      {children}
    </Text>
  );
}

/** A grey number panel: label, big counter number, a line under it. */
export function Figure({ label, value, sub, style }: { label: string; value: string; sub?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Panel style={[{ flex: 1, padding: 16 }, style]}>
      <Muted size={13}>{label}</Muted>
      <Text variant="num" size={32} lh={1.12}>
        {value}
      </Text>
      {sub ? (
        <Muted size={13} style={{ marginTop: 4 }}>
          {sub}
        </Muted>
      ) : null}
    </Panel>
  );
}

/** A plain list with bullets. */
export function Bullets({ items, size = 15, style }: { items: string[]; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      {items.map((t) => (
        <View key={t} style={{ flexDirection: "row", gap: 8 }}>
          <Text size={size}>{"•"}</Text>
          <Text size={size} lh={1.45} style={{ flex: 1 }}>
            {t}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** 0 to 1 once on mount (600 ms, ease-out): the one entrance a chart screen has. Still with Reduce Motion. */
function useGrow() {
  const reduce = useReduceMotion();
  const k = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    k.value = reduce ? 1 : withTiming(1, { duration: motion.t4, easing: motion.ease });
  }, [k, reduce]);
  return k;
}

function GrowBar({ h, k, style }: { h: number; k: ReturnType<typeof useSharedValue<number>>; style: StyleProp<ViewStyle> }) {
  const a = useAnimatedStyle(() => ({ height: Math.max(0, h * k.value) }));
  return <Animated.View style={[style, a]} />;
}

export interface Bar {
  label: string;
  value: number;
  tone?: "ink" | "signal" | "alert";
  /** Words above the bar ("15m"). */
  top?: string;
}

/** Bars standing on a line, tallest = `height`; they rise once when the screen opens. */
export function Bars({ bars, height = 72, gap = 8, labelSize = 11, radiusTop = 4, accessibilityLabel }: { bars: Bar[]; height?: number; gap?: number; labelSize?: number; radiusTop?: number; accessibilityLabel: string }) {
  const k = useGrow();
  const max = Math.max(1, ...bars.map((b) => b.value));
  const fill = { ink: color.ink, signal: color.signal, alert: color.alert };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", gap, alignItems: "flex-end" }}>
      {bars.map((b, i) => (
        <View key={`${b.label}-${i}`} style={{ flex: 1, alignItems: "center", gap: 4 }}>
          {b.top !== undefined && (
            <Text variant="num" size={12}>
              {b.top}
            </Text>
          )}
          <View style={{ height: Math.round((b.value / max) * height), width: "100%", justifyContent: "flex-end" }}>
            <GrowBar h={Math.max(2, Math.round((b.value / max) * height))} k={k} style={{ width: "100%", borderTopLeftRadius: radiusTop, borderTopRightRadius: radiusTop, backgroundColor: fill[b.tone ?? "ink"] }} />
          </View>
          <Muted size={labelSize} lh={1.2}>
            {b.label}
          </Muted>
        </View>
      ))}
    </View>
  );
}

export interface RangeItem {
  label: string;
  low: number;
  high: number;
  /** Words under the bar ("95 to 115"). */
  words?: string;
  /** What really happened, drawn as a dot (black inside the range, red outside). */
  actual?: number;
}

/** Floating range boxes on a shared scale (forecasts low to high), with optional dots for what happened. */
export function RangeBars({ items, height = 88, boxWidth = "60%", accessibilityLabel, wordsSize = 12 }: { items: RangeItem[]; height?: number; boxWidth?: `${number}%`; accessibilityLabel: string; wordsSize?: number }) {
  const k = useGrow();
  const values = items.flatMap((x) => [x.low, x.high, ...(x.actual === undefined ? [] : [x.actual])]);
  const lo = Math.min(...values, Infinity);
  const hi = Math.max(...values, -Infinity);
  const span = hi > lo ? hi - lo : 1;
  const y = (v: number) => ((v - lo) / span) * (height - 12) + 6;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ flexDirection: "row", gap: 4 }}>
      {items.map((x, i) => {
        const bottom = y(x.low);
        const h = Math.max(12, y(x.high) - bottom);
        const inside = x.actual === undefined || (x.actual >= x.low && x.actual <= x.high);
        return (
          <View key={`${x.label}-${i}`} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            <View style={{ height, width: "100%", alignItems: "center" }}>
              <View style={{ position: "absolute", bottom, width: boxWidth, height: h, justifyContent: "flex-end" }}>
                <GrowBar h={h} k={k} style={{ width: "100%", borderRadius: 4, borderWidth: 1, borderColor: color.leaf, backgroundColor: "rgba(6,112,42,0.2)" }} />
              </View>
              {x.actual !== undefined && (
                <View style={{ position: "absolute", bottom: y(x.actual) - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: inside ? color.ink : color.alert }} />
              )}
            </View>
            {x.words ? (
              <Text variant="num" size={wordsSize}>
                {x.words}
              </Text>
            ) : null}
            <Muted size={11} lh={1.2}>
              {x.label}
            </Muted>
          </View>
        );
      })}
    </View>
  );
}

/** A suggestion's action: tapped once it shows a Done chip, with Undo in the toast (the website's OnceButton). */
export function OnceButton({ label, done, message, onDo, onUndo }: { label: string; done: string; message: string; onDo?: () => boolean | void; onUndo?: () => void }) {
  const [on, setOn] = useState(false);
  if (on) return <Chip tone="ok" icon="check">{done}</Chip>;
  return (
    <Button
      size="sm"
      tone="out"
      haptic="success"
      onPress={() => {
        if (onDo && onDo() === false) return;
        setOn(true);
        toast(message, {
          tone: "ok",
          action: {
            label: "Undo",
            onPress: () => {
              onUndo?.();
              setOn(false);
            },
          },
        });
      }}
    >
      {label}
    </Button>
  );
}

/** A tip row: bold title, a grey why, and its action on the right. */
export function TipRow({ title, why, right, divider = true }: { title: string; why: string; right?: ReactNode; divider?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: divider ? 1 : 0, borderBottomColor: color.rule }}>
      <View style={{ flex: 1 }}>
        <Text weight={600} lh={1.35}>
          {title}
        </Text>
        <Muted size={14} lh={1.45}>
          {why}
        </Muted>
      </View>
      {right}
    </View>
  );
}

/** "i" and a muted line: notes under charts. */
export function InfoLine({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", gap: 8, alignItems: "flex-start" }, style]}>
      <Icon name="info" size={14} color={color.smoke} style={{ marginTop: 3 }} />
      <Text size={13} muted lh={1.45} style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { router, type Href } from "expo-router";
import { Button, Chip, color, ErrorText, Headline, haptic, Icon, IconButton, Muted, Panel, Sheet, Switch, Text, motion, radius, useReduceMotion } from "@/ui";

/**
 * Screen-only pieces for the registration and settings boards (the website draws them with
 * screens/join/parts/form.tsx and forms.css): headers, the step bar, radio cards, select boxes and
 * settings rows.
 */

/** Back: the screen before, or `fallback` when the app was opened right here. */
export function goBack(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** The 8-step registration bar: each step fills from the left as the owner moves on. */
export function StepBar({ n, style }: { n: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Registration progress" accessibilityValue={{ min: 1, max: 8, now: n }} style={[{ flexDirection: "row", gap: 4 }, style]}>
      {Array.from({ length: 8 }, (_, i) => (
        <StepCell key={i} on={i < n} />
      ))}
    </View>
  );
}

function StepCell({ on }: { on: boolean }) {
  const reduce = useReduceMotion();
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    fill.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: motion.t3, easing: motion.ease });
  }, [on, reduce, fill]);
  const style = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: color.rule, overflow: "hidden" }}>
      <Animated.View style={[{ height: 6, backgroundColor: color.ink }, style]} />
    </View>
  );
}

/** Back arrow and a 26 px title on one line, with an optional step count and bar under it. */
export function TitleHead({ title, back, step, suffix, right, size = 26 }: { title: string; back: Href; step?: number; suffix?: string; right?: ReactNode; size?: number }) {
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" onPress={() => goBack(back)} style={{ marginLeft: -10 }} />
        <Headline size={size} style={{ flex: 1 }} numberOfLines={2}>
          {title}
        </Headline>
        {right}
      </View>
      {step ? (
        <>
          <Muted size={14} weight={600} style={{ marginTop: 2 }}>
            {`Step ${step} of 8${suffix ? `, ${suffix}` : ""}`}
          </Muted>
          <StepBar n={step} style={{ marginTop: 6 }} />
        </>
      ) : null}
    </>
  );
}

/** Back arrow with the step count beside it (B03, B04). */
export function InlineHead({ back, step }: { back: Href; step: number }) {
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" onPress={() => goBack(back)} style={{ marginLeft: -10 }} />
        <Muted size={14} weight={600}>{`Step ${step} of 8`}</Muted>
      </View>
      <StepBar n={step} style={{ marginTop: 4 }} />
    </>
  );
}

/** A section label (16 px, 600). */
export function Section({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text weight={600}>{children}</Text>
    </View>
  );
}

/** The grey note at the bottom of many boards (.panel, 14 px). */
export function Note({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: "pending" }) {
  return (
    <Panel style={[{ paddingVertical: 14, paddingHorizontal: 16 }, tone === "pending" && { backgroundColor: color.pendingBg }, style]}>
      {typeof children === "string" ? (
        <Text size={14} lh={1.5} color={tone === "pending" ? "#5C3D00" : undefined}>
          {children}
        </Text>
      ) : (
        children
      )}
    </Panel>
  );
}

/** The radio ring: grey and empty, or black with a dot that springs in. */
export function Ring({ on }: { on: boolean }) {
  const reduce = useReduceMotion();
  const dot = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    dot.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: motion.t2, easing: motion.ease });
  }, [on, reduce, dot]);
  const inner = useAnimatedStyle(() => ({ transform: [{ scale: dot.value }] }));
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? color.ink : color.stone, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.ink }, inner]} />
    </View>
  );
}

export interface Choice<V extends string = string> {
  value: V;
  title: ReactNode;
  sub?: ReactNode;
}

/**
 * Radio cards as drawn on the boards: the chosen one a black-edged slip with a filled dot, the
 * others plain cards with an empty ring.
 */
export function ChoiceCards<V extends string>({
  value,
  options,
  onPick,
  label,
  gap = 8,
  first = 12,
  error,
}: {
  value: V | null;
  options: Choice<V>[];
  onPick: (value: V) => void;
  label: string;
  gap?: number;
  first?: number;
  error?: string | null;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onPick(o.value);
            }}
            style={({ pressed }) => ({
              marginTop: i === 0 ? first : gap,
              paddingVertical: 12,
              paddingHorizontal: 14,
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              borderRadius: radius.card,
              borderWidth: on ? 2 : 1,
              borderColor: on ? color.ink : color.rule,
              backgroundColor: color.paper,
              transform: [{ scale: pressed ? 0.99 : 1 }],
            })}
          >
            <Ring on={on} />
            <View style={{ flex: 1 }}>
              {typeof o.title === "string" ? <Text lh={1.35}>{o.title}</Text> : o.title}
              {o.sub ? typeof o.sub === "string" ? <Muted size={14} lh={1.45}>{o.sub}</Muted> : o.sub : null}
            </View>
          </Pressable>
        );
      })}
      {error ? <ErrorText style={{ marginTop: 6 }}>{error}</ErrorText> : null}
    </View>
  );
}

/** Plain radio rows (GST type): a grey ring, or a thick green ring when chosen. */
export function RadioRows<V extends string>({ value, options, onPick, label }: { value: V; options: { value: V; label: string }[]; onPick: (value: V) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 6 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onPick(o.value);
            }}
            style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 4 }}
          >
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? color.leaf : color.smoke }} />
            <Text>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A select box (the web's <select>): shows the choice; tapping opens a sheet of the options. */
export function SelectField({ label, value, options, onChange, hint, style }: { label: string; value: string; options: string[]; onChange: (value: string) => void; hint?: string; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text size={15} weight={600} lh={1.4}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint="Opens the choices"
        onPress={() => {
          haptic.select();
          setOpen(true);
        }}
        style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: pressed ? color.ink : color.rule, backgroundColor: color.paper })}
      >
        <Text numberOfLines={1} style={{ flex: 1 }}>
          {value}
        </Text>
        <Icon name="back" size={16} color={color.smoke} style={{ transform: [{ rotate: "-90deg" }] }} />
      </Pressable>
      {hint ? <Muted size={14}>{hint}</Muted> : null}
      <Sheet open={open} onClose={() => setOpen(false)} label={label} title={label}>
        <ChoiceCards
          label={label}
          value={value}
          first={0}
          options={options.map((o) => ({ value: o, title: o }))}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

/** A settings row: words on the left (title 600, a grey line under it), a control on the right. */
export function SettingRow({ title, sub, right, divider = true, bold = true, onPress, accessibilityLabel }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; divider?: boolean; bold?: boolean; onPress?: () => void; accessibilityLabel?: string }) {
  const body = (
    <>
      <View style={{ flex: 1 }}>
        {typeof title === "string" ? (
          <Text weight={bold ? 600 : 400} lh={1.35}>
            {title}
          </Text>
        ) : (
          title
        )}
        {sub ? typeof sub === "string" ? <Muted size={14} lh={1.45}>{sub}</Muted> : sub : null}
      </View>
      {right}
    </>
  );
  const base: ViewStyle = { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: divider ? 1 : 0, borderBottomColor: color.rule };
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: color.counter }]}>
      {body}
    </Pressable>
  );
}

/** A settings row with an on/off switch. */
export function SwitchRow({ title, sub, on, onChange, divider = true }: { title: string; sub?: string; on: boolean; onChange: (on: boolean) => void; divider?: boolean }) {
  return <SettingRow title={title} sub={sub} divider={divider} right={<Switch on={on} onChange={onChange} label={title} />} />;
}

/** "Label ... value" lines in a card (B43, B44, B08b). */
export function KeyLines({ lines }: { lines: [string, ReactNode][] }) {
  return (
    <View>
      {lines.map(([key, value]) => (
        <View key={key} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
          <Muted size={15}>{key}</Muted>
          {typeof value === "string" ? (
            <Text size={15} style={{ flexShrink: 1, textAlign: "right" }}>
              {value}
            </Text>
          ) : (
            value
          )}
        </View>
      ))}
    </View>
  );
}

/** The primary action in the dock. */
export function DockButton({ children, onPress, busy, disabled, testID }: { children: string; onPress: () => void; busy?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Button size="lg" full busy={busy} disabled={disabled} onPress={onPress} testID={testID}>
      {children}
    </Button>
  );
}

/** One of a few short choices as chips (inside sheets, where a select would open a second sheet). */
export function ChipChoice({ label, value, options, onPick, hint }: { label: string; value: string; options: string[]; onPick: (value: string) => void; hint?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text size={15} weight={600} lh={1.4}>
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o === value;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              hitSlop={4}
              onPress={() => {
                if (on) return;
                haptic.select();
                onPick(o);
              }}
            >
              <Chip tone={on ? "ink" : "plain"} height={36} size={14}>
                {o}
              </Chip>
            </Pressable>
          );
        })}
      </View>
      {hint ? <Muted size={14}>{hint}</Muted> : null}
    </View>
  );
}

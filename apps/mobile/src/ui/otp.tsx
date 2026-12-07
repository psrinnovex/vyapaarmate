import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Platform, Pressable, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { haptic } from "./haptics";
import { Text } from "./text";
import { color, motion, useTheme } from "./theme";

export interface OtpHandle {
  focus(): void;
  clear(): void;
}

/**
 * One-time code boxes (6 by default). One real input sits over the boxes, so typing, Backspace,
 * pasting a whole code and the phone's SMS code suggestion all work. Calls onComplete once all
 * boxes hold a digit (again only if the code changes). `error` shakes the boxes red.
 */
export const Otp = forwardRef<OtpHandle, {
  length?: number;
  value?: string;
  defaultValue?: string;
  onChange?: (code: string) => void;
  onComplete?: (code: string) => void;
  error?: boolean;
  height?: number;
  fontSize?: number;
  autoFocus?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
}>(function Otp({ length = 6, value, defaultValue = "", onChange, onComplete, error = false, height = 56, fontSize = 28, autoFocus = false, label = "Code", style }, ref) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const input = useRef<TextInput>(null);
  const [inner, setInner] = useState(defaultValue.replace(/\D/g, "").slice(0, length));
  const code = value ?? inner;
  const [focused, setFocused] = useState(false);
  const completed = useRef<string | null>(null);
  const shake = useSharedValue(0);

  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    clear: () => {
      setInner("");
      completed.current = null;
      onChange?.("");
    },
  }));

  useEffect(() => {
    if (!error) return;
    haptic.error();
    if (reduce) return;
    const t = { duration: motion.t3 / 5, easing: motion.ease };
    shake.value = withSequence(withTiming(-6, t), withTiming(6, t), withTiming(-4, t), withTiming(4, t), withTiming(0, t));
  }, [error, reduce, shake]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const update = (text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, length);
    setInner(clean);
    onChange?.(clean);
    if (clean.length === length) {
      if (completed.current !== clean) {
        completed.current = clean;
        onComplete?.(clean);
      }
    } else completed.current = null;
  };

  const active = Math.min(code.length, length - 1);
  return (
    <Animated.View style={[{ position: "relative" }, shakeStyle, style]}>
      <Pressable onPress={() => input.current?.focus()} accessible={false} style={{ flexDirection: "row", gap: 8 }}>
        {Array.from({ length }, (_, i) => (
          <Cell key={i} digit={code[i] ?? ""} active={focused && i === active} error={error} height={height} fontSize={fontSize} night={theme.night} />
        ))}
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={update}
        maxLength={length}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        autoFocus={autoFocus}
        caretHidden
        contextMenuHidden={false}
        accessibilityLabel={`${label}, ${length} digits`}
        accessibilityHint="Type or paste the code."
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor="transparent"
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: "transparent", fontSize: 1 }}
      />
    </Animated.View>
  );
});

function Cell({ digit, active, error, height, fontSize, night }: { digit: string; active: boolean; error: boolean; height: number; fontSize: number; night: boolean }) {
  const pop = useSharedValue(1);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!digit || reduce) return;
    pop.value = withSequence(withTiming(0.85, { duration: 0 }), withSpring(1, motion.spring));
  }, [digit, reduce, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const border = error ? color.alert : active ? color.leaf : digit ? (night ? color.paper : color.ink) : night ? color.nightRule : color.rule;
  const thick = error || active || digit ? 2 : 1;
  return (
    <View style={{ flex: 1, position: "relative" }}>
      {active && !error && (
        <View pointerEvents="none" style={{ position: "absolute", top: -3, left: -3, right: -3, bottom: -3, borderRadius: 11, borderWidth: 3, borderColor: "rgba(6,112,42,0.18)" }} />
      )}
      <View style={{ height, borderRadius: 8, borderWidth: thick, borderColor: border, alignItems: "center", justifyContent: "center", backgroundColor: night ? color.nightRaised : color.paper }}>
        <Animated.View style={popStyle}>
          <Text variant="num" size={fontSize} lh={1}>
            {digit}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

import { useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import Animated, { FadeInUp, FadeOutDown, LinearTransition, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "./haptics";
import { Icon } from "./icon";
import { Text } from "./text";
import { color, motion, night, shadow, ThemeContext } from "./theme";

type Tone = "ok" | "bad" | "info";
interface ToastItem {
  id: number;
  text: ReactNode;
  tone?: Tone;
  action?: { label: string; onPress: () => void };
}

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Space at the bottom taken by the focused screen's tab bar and dock, so toasts float above them (set by Screen). */
let bottomInset = 0;
const insets = new Map<string, number>();
const insetListeners = new Set<() => void>();
export function setToastInset(owner: string, px: number | null) {
  if (px === null) insets.delete(owner);
  else insets.set(owner, px);
  const next = Math.max(0, ...insets.values());
  if (next === bottomInset) return;
  bottomInset = next;
  insetListeners.forEach((l) => l());
}

/**
 * A short message at the bottom of the screen for a few seconds, above the keyboard and the tab
 * bar. `tone` adds an icon (and an error buzz for "bad"); `action` adds a button such as Undo.
 */
export function toast(text: ReactNode, options: { tone?: Tone; action?: ToastItem["action"]; ms?: number } = {}) {
  const id = ++seq;
  items = [...items, { id, text, tone: options.tone, action: options.action }].slice(-3);
  emit();
  if (options.tone === "bad") haptic.error();
  if (typeof text === "string") AccessibilityInfo.announceForAccessibility(text);
  setTimeout(() => dismissToast(id), options.ms ?? (options.action ? 5000 : 3200));
  return id;
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

/** Mounted once at the root (src/app/_layout.tsx). */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  const inset = useSyncExternalStore(
    (l) => {
      insetListeners.add(l);
      return () => {
        insetListeners.delete(l);
      };
    },
    () => bottomInset,
    () => bottomInset
  );
  const safe = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { height } = useReanimatedKeyboardAnimation();
  // Above the focused screen's tab bar and dock (which already clear the home indicator).
  const base = inset || safe.bottom;
  // With the keyboard up, toasts rise with it and stay clear of a dock riding on it.
  const ride = useAnimatedStyle(() => ({ transform: [{ translateY: height.value }] }));
  return (
    <ThemeContext.Provider value={night}>
      <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: 0, right: 0, bottom: base + 24, alignItems: "center" }, ride]}>
        <View pointerEvents="box-none" style={{ width: "92%", maxWidth: 420, gap: 8 }}>
          {list.map((t) => (
            <Animated.View
              key={t.id}
              entering={FadeInUp.springify().stiffness(motion.spring.stiffness).damping(motion.spring.damping)}
              exiting={FadeOutDown.duration(motion.t2)}
              layout={reduce ? undefined : LinearTransition.springify().stiffness(motion.spring.stiffness).damping(motion.spring.damping)}
              accessibilityLiveRegion="polite"
              accessibilityRole={t.tone === "bad" ? "alert" : "text"}
              style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink }, shadow]}
            >
              {t.tone === "ok" && <Icon name="check" size={18} color={color.signal} />}
              {t.tone === "bad" && <Icon name="alert" size={18} color="#FF8A8A" />}
              {t.tone === "info" && <Icon name="info" size={18} color={color.paper} />}
              <View style={{ flex: 1 }}>{typeof t.text === "string" ? <Text size={15} lh={1.4}>{t.text}</Text> : t.text}</View>
              {t.action && (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={() => {
                    haptic.tap();
                    t.action?.onPress();
                    dismissToast(t.id);
                  }}
                >
                  <Text weight={700} size={15} color={color.signal}>
                    {t.action.label}
                  </Text>
                </Pressable>
              )}
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </ThemeContext.Provider>
  );
}

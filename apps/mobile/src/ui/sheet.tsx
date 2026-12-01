import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Headline } from "./text";
import { color, light, motion, radius, shadow, ThemeContext } from "./theme";

/**
 * A bottom sheet: springs up over a dimmed backdrop; closes with a tap outside, the Android back
 * button, or a drag down on its grip. It rides above the keyboard, so its fields and buttons stay
 * in view. Content scrolls when it is taller than 92% of the screen.
 */
export function Sheet({
  open,
  onClose,
  label,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** What a screen reader calls the sheet. */
  label: string;
  /** An optional headline at the top (26 px). */
  title?: string;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [height, setHeight] = useState(0);
  const { height: screen } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const y = useSharedValue(screen);
  const shade = useSharedValue(0);
  const kb = useReanimatedKeyboardAnimation();

  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    if (open && height) {
      y.value = reduce ? 0 : withSpring(0, motion.spring);
      shade.value = withTiming(1, { duration: reduce ? 0 : motion.t2 });
    } else if (!open) {
      shade.value = withTiming(0, { duration: reduce ? 0 : motion.t2 });
      y.value = withTiming(height || screen, { duration: reduce ? 0 : 220, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
  }, [open, mounted, height, reduce, screen, y, shade]);

  const drag = Gesture.Pan()
    .onChange((e) => {
      y.set(Math.max(0, y.get() + e.changeY));
    })
    .onEnd((e) => {
      if (y.get() > 90 || e.velocityY > 600) runOnJS(onClose)();
      else y.set(withSpring(0, motion.spring));
    });

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value + kb.height.value + kb.progress.value * safe.bottom }] }), [safe.bottom]);
  const backdrop = useAnimatedStyle(() => ({ opacity: shade.value }));

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <ThemeContext.Provider value={light}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.42)" }, backdrop]}>
            <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View
            accessibilityViewIsModal
            accessibilityLabel={label}
            onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
            style={[
              {
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                alignSelf: "center",
                width: "100%",
                maxWidth: 560,
                maxHeight: screen * 0.92,
                backgroundColor: color.paper,
                borderTopLeftRadius: radius.sheet,
                borderTopRightRadius: radius.sheet,
                paddingBottom: 28 + safe.bottom,
              },
              shadow,
              panel,
            ]}
          >
            <GestureDetector gesture={drag}>
              <View style={{ paddingTop: 10, paddingBottom: 14, alignItems: "center" }} accessible={false}>
                <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: color.rule }} />
              </View>
            </GestureDetector>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
              {title ? (
                <Headline size={26} style={{ marginBottom: 12 }}>
                  {title}
                </Headline>
              ) : null}
              {children}
            </ScrollView>
          </Animated.View>
        </GestureHandlerRootView>
      </ThemeContext.Provider>
    </Modal>
  );
}

import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { Platform, Pressable, TextInput, View, type LayoutChangeEvent } from "react-native";
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { color, font, haptic, Icon, IconButton, motion, useReduceMotion } from "@/ui";

const EXTRAS = 92;
const PILL = 44;

/**
 * C01's search in the top row, as the website's: the search icon's pill grows to fill the row
 * while save and share fold away, in one 280 ms motion on one curve, and folds back with the X.
 * The input is always mounted (only folded), so focusing it in the tap keeps the keyboard up.
 */
export function ShopSearchBar({
  open,
  onOpen,
  onClose,
  query,
  onQuery,
  inputRef,
  placeholder,
  extras,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  query: string;
  onQuery: (text: string) => void;
  inputRef: RefObject<TextInput | null>;
  placeholder: string;
  extras: ReactNode;
}) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const p = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    p.value = withTiming(open ? 1 : 0, { duration: reduce ? 0 : 280, easing: motion.ease });
  }, [open, reduce, p]);

  const extrasStyle = useAnimatedStyle(() => ({
    width: interpolate(p.value, [0, 1], [EXTRAS, 0]),
    marginRight: interpolate(p.value, [0, 1], [4, 0]),
    opacity: interpolate(p.value, [0, 0.5], [1, 0], "clamp"),
  }));
  const pillStyle = useAnimatedStyle(() => ({
    width: width ? interpolate(p.value, [0, 1], [PILL, width]) : PILL,
    backgroundColor: interpolateColor(p.value, [0, 1], ["rgba(242,244,240,0)", color.counter]),
  }));
  const inside = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0.45, 1], [0, 1], "clamp") }));

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, minWidth: 0, flexDirection: "row", justifyContent: "flex-end", alignItems: "center" }}>
      <Animated.View
        style={[{ flexDirection: "row", gap: 4, overflow: "hidden" }, extrasStyle]}
        pointerEvents={open ? "none" : "auto"}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? "no-hide-descendants" : "auto"}
      >
        {extras}
      </Animated.View>
      <Animated.View style={[{ height: PILL, borderRadius: PILL / 2, flexDirection: "row", alignItems: "center", overflow: "hidden" }, pillStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search the menu"
          accessibilityState={{ expanded: open }}
          disabled={open}
          hitSlop={6}
          onPress={() => {
            haptic.select();
            onOpen();
            inputRef.current?.focus();
          }}
          style={{ width: PILL, height: PILL, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="search" size={open ? 20 : 22} color={open ? color.smoke : color.ink} />
        </Pressable>
        <Animated.View style={[{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center" }, inside]} pointerEvents={open ? "auto" : "none"}>
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={onQuery}
            editable={open}
            placeholder={placeholder}
            placeholderTextColor={color.smoke}
            selectionColor={color.leaf}
            cursorColor={color.leaf}
            accessibilityLabel="Search the menu"
            returnKeyType="search"
            autoCorrect={false}
            submitBehavior="blurAndSubmit"
            style={[{ flex: 1, minWidth: 0, height: PILL, padding: 0, fontFamily: font.body, fontSize: 16, color: color.ink }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]}
          />
          <View accessibilityElementsHidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"}>
            <IconButton name="close" label="Close search" size={20} onPress={onClose} />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

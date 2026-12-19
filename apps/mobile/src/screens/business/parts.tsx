import { useCallback, useState, type ReactNode } from "react";
import { BackHandler, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { guessFood } from "@shared/food-mark";
import type { FoodType } from "@shared/sync/model";
import { Act, Button, color, ErrorText, FoodMark, Headline, haptic, IconButton, Muted, Panel, pinned, Sheet, Skeleton, Text } from "@/ui";
import { routes } from "@/routes";

/**
 * Pieces the running-the-shop boards share: the back-and-title bar, number panels, key and value
 * rows, and the veg / egg / non-veg choice with its marks.
 */

/** Back, the title (26 px, as on the boards) and an optional text action on the right ("Save"). */
export const TitleBar = pinned(function TitleBar({
  title,
  action,
  backTo = routes.business.more as string,
  onBack,
  style,
}: {
  title: string;
  action?: { label: string; onPress: () => void; disabled?: boolean };
  backTo?: string;
  onBack?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 4 }, style]}>
      <IconButton name="back" label="Back" onPress={() => (onBack ? onBack() : goBack(backTo))} style={{ marginLeft: -10 }} />
      <Headline size={26} style={{ flex: 1, minWidth: 0 }} numberOfLines={2}>
        {title}
      </Headline>
      {action && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: action.disabled }}
          disabled={action.disabled}
          onPress={action.onPress}
          hitSlop={8}
          style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 4, justifyContent: "center", opacity: action.disabled ? 0.45 : pressed ? 0.6 : 1 })}
        >
          <Text weight={700} color={color.leaf} style={{ textDecorationLine: "underline" }}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
});

export function goBack(backTo: string) {
  if (router.canGoBack()) router.back();
  else router.replace(backTo as never);
}

/**
 * "Leave without saving?" (as the website's LeaveGuard): asked by the back button and Android's
 * back button while a form has changes. `ask` is the leave the person tried; null keeps it closed.
 */
export function useLeaveGuard(dirty: boolean) {
  const [asking, setAsking] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!dirty) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setAsking(true);
        return true;
      });
      return () => sub.remove();
    }, [dirty]),
  );
  const ask = () => {
    if (dirty) setAsking(true);
    return dirty;
  };
  return { asking, ask, close: () => setAsking(false) };
}

export function LeaveSheet({ open, count, onSave, onLeave, onClose }: { open: boolean; count: number; onSave: () => void; onLeave: () => void; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label="Unsaved changes" title="Leave without saving?">
      <Text size={15} style={{ marginTop: 8 }}>
        You changed {count === 1 ? "one thing" : `${count} things`} on this page. If you leave now, {count === 1 ? "it goes" : "they go"} back to what was saved.
      </Text>
      <View style={{ gap: 8, marginTop: 20 }}>
        <Button size="lg" full onPress={onSave}>
          Save and leave
        </Button>
        <Button size="md" full tone="out" onPress={onLeave}>
          Leave without saving
        </Button>
        <Button size="md" full tone="ghost" onPress={onClose}>
          Keep editing
        </Button>
      </View>
    </Sheet>
  );
}

/**
 * A counter-grey number panel: a small label over a big counter number. The label takes any spare
 * height, so the numbers of panels in one row line up when one label runs to two lines.
 */
export function Stat({ label, children, sub, style }: { label: string; children: ReactNode; sub?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Panel style={[{ flex: 1, paddingVertical: 12, paddingHorizontal: 12 }, style]}>
      <Muted size={12} lh={1.5} style={{ flexGrow: 1 }}>
        {label}
      </Muted>
      {children}
      {sub ? (
        <Muted size={12} lh={1.4}>
          {sub}
        </Muted>
      ) : null}
    </Panel>
  );
}

/** "Order    #142": a muted key and its value, right-aligned. */
export function KeyValue({ k, children, size = 15 }: { k: string; children: ReactNode; size?: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
      <Muted size={size}>{k}</Muted>
      <View style={{ flexShrink: 1, alignItems: "flex-end" }}>
        {typeof children === "string" ? (
          <Text size={size} style={{ textAlign: "right" }}>
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

/** Section heading inside a screen (bold 16 px, as "Settings" and "Options" on the boards). */
export function Heading({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text weight={700}>{children}</Text>
    </View>
  );
}

const FOODS = [
  { value: "VEG", label: "Veg" },
  { value: "EGG", label: "Egg" },
  { value: "NON_VEG", label: "Non-veg" },
] as const;

/** Veg, Egg, Non-veg as a segmented choice with the menu marks (B24). */
export function FoodChoice({ value, onChange, style }: { value: FoodType | null; onChange: (v: FoodType) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Food type" style={[{ flexDirection: "row", padding: 4, borderRadius: 10, backgroundColor: color.counter }, style]}>
      {FOODS.map((f) => {
        const on = f.value === value;
        return (
          <Pressable
            key={f.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={f.label}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(f.value);
            }}
            style={{
              flex: 1,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 8,
              paddingHorizontal: 8,
              borderRadius: 6,
              backgroundColor: on ? color.paper : "transparent",
            }}
          >
            <FoodMark food={f.value} />
            <Text size={15} weight={on ? 700 : 600} muted={!on} lh={1.5}>
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The mark a food item is saved with: the owner's choice, or else the one its name points to. */
export function foodOf(picked: FoodType | null, name: string): { food: FoodType | null; guessed: boolean } {
  if (picked) return { food: picked, guessed: false };
  const guess = guessFood(name);
  return { food: guess, guessed: !!guess };
}

/**
 * Veg, egg or non-veg for a food item. Until the owner picks, it follows the item's name and says
 * so; with nothing to go on it asks, and `error` shows once they try to save.
 */
export function FoodPick({ picked, name, onPick, error, style }: { picked: FoodType | null; name: string; onPick: (food: FoodType) => void; error?: string | null; style?: StyleProp<ViewStyle> }) {
  const { food, guessed } = foodOf(picked, name);
  return (
    <View style={[{ gap: 6 }, style]}>
      <FoodChoice value={food} onChange={onPick} />
      {error ? <ErrorText>{error}</ErrorText> : guessed ? <Muted size={13}>Marked from the name, change it if that is wrong</Muted> : !food ? <Muted size={13}>Choose veg, egg or non-veg</Muted> : null}
    </View>
  );
}

/** A list of radio rows in a sheet (choose a month, a type, a template). */
export function Choices({ items, index, onPick }: { items: string[]; index: number; onPick: (i: number) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 12 }}>
      {items.map((label, i) => {
        const on = i === index;
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              haptic.select();
              onPick(i);
            }}
            style={({ pressed }) => ({
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderRadius: 14,
              borderWidth: on ? 2 : 1,
              borderColor: on ? color.ink : color.rule,
              backgroundColor: pressed ? color.counter : color.paper,
            })}
          >
            <Text weight={on ? 700 : 500}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The loading picture for a list screen: a title bar and rows. */
export function ListSkeleton({ rows = 5, title = true }: { rows?: number; title?: boolean }) {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      {title && <Skeleton w={180} h={32} r={8} style={{ marginTop: 8 }} />}
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={52} r={10} style={{ marginTop: 12 }} />
      ))}
    </View>
  );
}

/** "Not found" with a way back. */
export function Missing({ text, back, onBack }: { text: string; back: string; onBack: () => void }) {
  return (
    <View style={{ marginTop: 12, gap: 12 }}>
      <Text>{text}</Text>
      <Text>
        <Act weight={700} onPress={onBack}>
          {back}
        </Act>
      </Text>
    </View>
  );
}

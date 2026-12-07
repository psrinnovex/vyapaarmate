import type { ReactNode } from "react";
import { Pressable } from "react-native";
import { router } from "expo-router";
import { isFood, isService, type ShopKind } from "@shared/sync/model";
import { Button, color, Headline, haptic, Label, Screen, Text } from "@/ui";
import { useBusinessId, useSnapshot } from "@/sync";
import { routes } from "@/routes";

/** The signed-in business, and whether a board for salons and clinics (or kitchens) fits it. */
export function useShop(fits: "service" | "salon" | "clinic" | "food") {
  const shopId = useBusinessId();
  const snapshot = useSnapshot();
  const shop = shopId ? snapshot.world.shops[shopId] : undefined;
  const test: Record<typeof fits, (kind: ShopKind) => boolean> = { service: isService, salon: (k) => k === "salon", clinic: (k) => k === "clinic", food: isFood };
  return { ...snapshot, shopId: shopId ?? "", shop, fits: !shop || test[fits](shop.kind) };
}

/** Shown when a board is for another kind of business (a tiffin shop opening the salon calendar). */
export function NotForThisShop({ title, text }: { title: string; text: string }) {
  return (
    <Screen back backTo={routes.business.more as string}>
      <Headline size={28} style={{ marginTop: 8 }}>
        {title}
      </Headline>
      <Text style={{ marginTop: 8 }}>{text}</Text>
      <Button tone="out" full style={{ marginTop: 20 }} onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.business.counter))}>
        Go back
      </Button>
    </Screen>
  );
}

/** A red outlined button (Cancel on B17). */
export function RedOutline({ label, accessibilityLabel, disabled, onPress, children }: { label?: string; accessibilityLabel?: string; disabled?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => ({ flex: 1, minHeight: 40, borderRadius: 6, borderWidth: 2, borderColor: color.alert, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? color.alertBg : "transparent" })}
    >
      <Label size={15} lh={1} color={color.alert}>
        {children}
      </Label>
    </Pressable>
  );
}

/** Red text action under a dock button ("Cancel booking"). */
export function RedLink({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => ({ minHeight: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Label size={15} lh={1} color={color.alert}>
        {children}
      </Label>
    </Pressable>
  );
}

import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { router, useLocalSearchParams } from "expo-router";
import { isService } from "@shared/sync/model";
import { Button, Chip, Clay, Field, haptic, Headline, motion, Screen, ShopBoard, Text, toast, useReduceMotion } from "@/ui";
import { useClient } from "@/sync";
import { routes } from "@/routes";
import { useOrder } from "@/screens/customer/hooks";
import { Empty, TitleBar } from "@/screens/customer/kit";
import { OrderGate } from "@/screens/customer/order-parts";
import { linesText } from "@/screens/customer/words";

const tagsFor = (kind: string) =>
  kind === "salon" ? ["On time", "Friendly", "Clean", "Good value"] : kind === "kirana" ? ["Packed well", "Fresh", "Ready on time", "Items missing"] : ["Hot and fresh", "Ready on time", "Good packing", "Too spicy"];

/** C17 Rate: stars, what stood out, a note only the shop sees (order.rate). Clinics are never rated. */
export default function Rate() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const client = useClient();
  const { ready, order, shop, refused, missing } = useOrder(key);
  const [stars, setStars] = useState<number | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;
  const before = order.rating ?? null;
  const s = stars ?? before?.stars ?? 0;
  const t = tags ?? before?.tags ?? [];
  const n = note ?? before?.note ?? "";

  if (shop.kind === "clinic")
    return (
      <Screen back backTo="/(customer)/(tabs)/orders">
        <Empty title="Clinics are never rated" text="Visits to a doctor are private, so there is nothing to rate here" action="Back to your orders" href={routes.customer.orders} clay="stethoscope" />
      </Screen>
    );

  const send = () => {
    if (!s) {
      haptic.warning();
      toast("Tap a star first", { tone: "info" });
      return;
    }
    const r = client.mutate("order.rate", { orderId: order.id, stars: s, tags: t, note: n.trim() });
    if (!r.ok) return; // The refusal shows as a toast.
    haptic.success();
    toast(`Thanks. ${shop.name} sees your ${s}-star rating.`, { tone: "ok", ms: 4500 });
    router.replace(routes.customer.orders);
  };

  return (
    <Screen
      dock={
        <Button size="lg" full onPress={send} haptic="none">
          Send
        </Button>
      }
    >
      <TitleBar back={routes.customer.orders} />
      <ShopBoard shop={shop} size={14} localSize={15} style={{ alignSelf: "flex-start" }} />
      <Headline size={34} style={{ marginTop: 20 }}>
        How was your {isService(shop.kind) ? "visit" : "order"}?
      </Headline>
      <Text size={15} muted style={{ marginTop: 8 }}>
        {isService(shop.kind) ? "Booking" : "Order"} #{order.token}, {linesText(order.lines, 1).replace(/ ×\d+/, "").toLowerCase()}
        {order.lines.length > 1 ? ` and ${order.lines.length - 1} more` : ""}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Stars" style={{ flexDirection: "row", gap: 8, marginTop: 24 }}>
        {[1, 2, 3, 4, 5].map((v) => (
          <Star key={v} value={v} on={v <= s} chosen={s === v} onPress={() => setStars(v)} />
        ))}
      </View>
      <View accessibilityLabel="What stood out" style={{ flexDirection: "row", gap: 8, marginTop: 20, flexWrap: "wrap" }}>
        {tagsFor(shop.kind).map((tag) => {
          const on = t.includes(tag);
          return (
            <Pressable
              key={tag}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => {
                haptic.select();
                setTags(on ? t.filter((x) => x !== tag) : [...t, tag]);
              }}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
            >
              <Chip tone={on ? "ink" : "plain"}>{tag}</Chip>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="A note to the shop (optional)"
        value={n}
        onChangeText={setNote}
        placeholder="Write something the owner should know"
        multiline
        rows={3}
        maxLength={400}
        returnKeyType="send"
        submitBehavior="blurAndSubmit"
        onSubmitEditing={send}
        style={{ marginTop: 16 }}
      />
      <Text size={13} muted style={{ marginTop: 8 }}>
        Only the shop sees your note. Clinics are never rated.
      </Text>
    </Screen>
  );
}

/** One star: grey until chosen; it pops when tapped. */
function Star({ value, on, chosen, onPress }: { value: number; on: boolean; chosen: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={`${value} of 5 stars`}
      hitSlop={4}
      onPress={() => {
        haptic.select();
        if (!reduce) scale.set(withSequence(withTiming(0.85, { duration: motion.t1, easing: motion.ease }), withTiming(1, { duration: motion.t2, easing: motion.ease })));
        onPress();
      }}
    >
      <Animated.View style={[pop, { opacity: on ? 1 : 0.35 }]}>
        <Clay name="star" size={48} />
      </Animated.View>
    </Pressable>
  );
}

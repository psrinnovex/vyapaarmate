import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { Button, color, Field, Flash, FoodMark, Headline, IconButton, Num, Panel, Photo, Sheet, Skeleton, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { itemByKey, sentence } from "@/screens/customer/data";
import { useShop } from "@/screens/customer/hooks";
import { useAdder } from "@/screens/customer/adder";
import { Stepper } from "@/screens/customer/kit";
import { useShopState } from "@/screens/customer/store";

/**
 * C02 Item: a sheet over the shop (a transparent screen, so the menu shows dimmed behind it). The
 * item's photo, food mark, price, a note for the kitchen, how many, and "Add for ₹40".
 */
export default function ItemSheet() {
  const { slug = "", item: key = "" } = useLocalSearchParams<{ slug: string; item: string }>();
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const [open, setOpen] = useState(true);
  const [qty, setQty] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { add, sheet } = useAdder(shop);
  const item = shop ? itemByKey(world, shop.id, key) : null;
  const line = item && cart.shopId === shop?.id ? cart.lines.find((l) => l.itemId === item.id) : undefined;

  // The sheet slides away first, then the screen goes.
  const close = (then?: () => void) => {
    setOpen(false);
    setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace(routes.customer.shop(slug));
      then?.();
    }, 230);
  };

  const body = () => {
    if (ready && (!shop || !item)) {
      return (
        <>
          <Headline size={26}>This item isn&apos;t on the menu</Headline>
          <Text style={{ marginTop: 8 }}>The shop may have changed its menu. Look at what they have now.</Text>
          <Button size="lg" full style={{ marginTop: 16 }} onPress={() => close()}>
            See the menu
          </Button>
        </>
      );
    }
    if (!shop || !item || !loaded) {
      return (
        <View style={{ gap: 12, paddingTop: 12 }}>
          <Skeleton h={30} w={180} />
          <Skeleton h={24} w={80} />
          <Skeleton h={56} />
        </View>
      );
    }
    const count = qty ?? line?.qty ?? 1;
    const text = note ?? line?.note ?? "";
    const out = !item.available || item.stock === 0;
    const max = item.stock ?? 50;
    const food = item.food === "VEG" ? "Vegetarian" : item.food === "EGG" ? "Contains egg" : item.food === "NON_VEG" ? "Non-vegetarian" : null;
    const category = world.categories[item.categoryId];
    const submit = () => {
      const done = () => {
        toast(count === 0 ? `${item.name} removed` : line ? "Cart updated" : `${item.name} added`, { tone: "ok", ms: 1800 });
        close(count === 0 ? undefined : () => router.push(routes.customer.cart()));
      };
      if (add(item.id, count, text.trim(), done)) done();
    };
    return (
      <>
        {item.photo ? <Photo value={item.photo} alt={item.name} ratio={4 / 3} priority radius={16} style={{ marginBottom: 12 }} /> : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            {food && item.food && (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <FoodMark food={item.food} />
                <Text size={13} green={item.food === "VEG"}>
                  {food}
                </Text>
              </View>
            )}
            <Headline size={30} style={{ marginTop: 8 }}>
              {item.name}
            </Headline>
            <Flash id={item.id} style={{ alignSelf: "flex-start" }}>
              <Num size={24} style={{ marginTop: 4 }}>
                {inr(item.price)}
              </Num>
            </Flash>
          </View>
          <IconButton name="close" label="Close" onPress={() => close()} style={{ marginRight: -10 }} />
        </View>
        {item.description ? (
          <Text size={15} style={{ marginTop: 8 }}>
            {item.description}
          </Text>
        ) : null}
        <Text size={15} style={{ marginTop: 8 }}>
          {sentence(`${category ? `${category.name} at ${shop.name}.` : shop.name}${item.stock !== null && !out ? ` ${item.stock} left today.` : ""}`)}
        </Text>
        {out ? (
          <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.alertBg }}>
            <Text size={15} color={color.alert} accessibilityRole="alert">
              Sold out for now. {shop.name} turns it back on when there is more.
            </Text>
          </Panel>
        ) : (
          <>
            <Field
              label="Note for the kitchen (optional)"
              value={text}
              maxLength={80}
              placeholder="For example, less spicy"
              onChangeText={setNote}
              returnKeyType="done"
              onSubmitEditing={submit}
              style={{ marginTop: 16 }}
            />
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginTop: 20 }}>
              <Stepper size="lg" value={count} name={item.name} max={max} onChange={(n) => setQty(Math.max(line ? 0 : 1, n))} />
              <Button size="lg" tone={count === 0 ? "danger" : "signal"} style={{ flex: 1 }} full onPress={submit} haptic={count === 0 ? "tap" : "success"}>
                {count === 0 ? "Remove from cart" : `${line ? "Update for" : "Add for"} ${inr(item.price * count)}`}
              </Button>
            </View>
          </>
        )}
      </>
    );
  };

  return (
    <>
      <Sheet open={open} onClose={() => close()} label={item?.name ?? "Item"}>
        {body()}
      </Sheet>
      {sheet}
    </>
  );
}

import { useState } from "react";
import { View } from "react-native";
import type { Shop } from "@shared/sync/model";
import { Button, Headline, Sheet, Text, toast } from "@/ui";
import { useSnapshot } from "@/sync";
import { setQty, startCart, useShopState } from "./store";

/** Adds to the cart, asking first when the cart holds another shop's items (a cart holds one shop). */
export function useAdder(shop: Shop | null) {
  const [ask, setAsk] = useState<{ itemId: string; qty: number; note?: string; then?: () => void } | null>(null);
  const { cart } = useShopState();
  const { world } = useSnapshot();
  const other = cart.shopId ? world.shops[cart.shopId] : null;
  const add = (itemId: string, qty: number, note?: string, then?: () => void) => {
    if (!shop) return false;
    if (setQty(shop.id, itemId, qty, note)) return true;
    setAsk({ itemId, qty, note, then });
    return false;
  };
  const sheet = (
    <Sheet open={!!ask} onClose={() => setAsk(null)} label="Start a new cart?">
      <Headline size={26}>Start a new cart?</Headline>
      <Text style={{ marginTop: 8 }}>
        Your cart has items from <Text weight={700}>{other?.name ?? "another shop"}</Text>. A cart holds one shop at a time.
      </Text>
      <View style={{ gap: 8, marginTop: 20 }}>
        <Button
          size="lg"
          full
          onPress={() => {
            if (shop && ask) {
              startCart(shop.id, [{ itemId: ask.itemId, qty: ask.qty, ...(ask.note ? { note: ask.note } : null) }]);
              toast(`New cart for ${shop.name}`, { tone: "ok" });
              ask.then?.();
            }
            setAsk(null);
          }}
        >
          Start a new cart
        </Button>
        <Button size="lg" tone="out" full onPress={() => setAsk(null)}>
          Keep my cart
        </Button>
      </View>
    </Sheet>
  );
  return { add, sheet };
}

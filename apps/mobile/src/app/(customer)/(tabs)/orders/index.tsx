import { Pressable, View } from "react-native";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService, type Order, type Shop, type World } from "@shared/sync/model";
import { Arrive, Button, Card, Chip, color, Flash, Headline, Num, Slip, Screen, Text, toast } from "@/ui";
import { refresh, useAccount, useClock } from "@/sync";
import { routes } from "@/routes";
import { earlierLine, nowChip, splitOrders } from "@/screens/customer/account-data";
import { Loading, Nudge } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";
import { linesText } from "@/screens/customer/words";

const open = (order: Order, shop: Shop) => router.push(isService(shop.kind) ? routes.customer.booking(order.publicToken) : routes.customer.track(order.publicToken));

/** C21 Your orders (the Orders tab): in progress now (live), and earlier ones with Reorder or Book again. */
export default function MyOrders() {
  const { account } = useAccount();
  const { ready, world, orders } = useMyOrders();
  const now = useClock(30_000);
  const { now: current, earlier } = splitOrders(orders);

  return (
    <Screen pad={[52, 20, 0]} onRefresh={refresh}>
      <Headline size={32}>Your orders</Headline>
      {!ready ? (
        <Loading />
      ) : !orders.length ? (
        account ? (
          <Nudge text="No orders yet. Your orders and bookings show here as soon as you place one." signIn={false} />
        ) : (
          <Nudge text="Sign in with your phone to see orders from every shop, or place one on this phone" />
        )
      ) : null}

      {ready && current.length > 0 && (
        <Text size={14} weight={600} muted style={{ marginTop: 16 }}>
          Now
        </Text>
      )}
      {/* Orders already there show at once; one that arrives later springs in. */}
      {ready && (
        <LayoutAnimationConfig skipEntering>
          {current.map((order, i) => {
            const shop = world.shops[order.shopId];
            if (!shop) return null;
            const chip = nowChip(shop, order, now);
            const Box = i === 0 ? Slip : Card;
            return (
              <Arrive key={order.id} style={{ marginTop: i ? 12 : 8 }}>
                <Box onPress={() => open(order, shop)} accessibilityLabel={`${shop.name}, ${chip.text}, token ${order.token}`} style={{ padding: 16 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text weight={700} numberOfLines={1} style={{ flexShrink: 1 }}>
                      {shop.name}
                    </Text>
                    <Flash id={order.id}>
                      <Chip tone={chip.tone}>{chip.text}</Chip>
                    </Flash>
                  </View>
                  <Text size={14} muted numberOfLines={2} style={{ marginTop: 4 }}>
                    Token {order.token}, {linesText(order.lines)}
                  </Text>
                </Box>
              </Arrive>
            );
          })}
        </LayoutAnimationConfig>
      )}

      {ready && earlier.length > 0 && (
        <Text size={14} weight={600} muted style={{ marginTop: 24 }}>
          Earlier
        </Text>
      )}
      {ready && (
        <View style={{ marginTop: 4 }}>
          {earlier.map((order, i) => {
            const shop = world.shops[order.shopId];
            if (!shop) return null;
            return <EarlierRow key={order.id} order={order} shop={shop} world={world} last={i === earlier.length - 1} />;
          })}
        </View>
      )}
    </Screen>
  );
}

function EarlierRow({ order, shop, world, last }: { order: Order; shop: Shop; world: World; last: boolean }) {
  const service = isService(shop.kind);
  const again = () => {
    if (service) {
      router.push(routes.customer.book(shop.slug));
      return;
    }
    if (!order.lines.some((l) => world.items[l.itemId]?.available)) {
      toast("Those items aren't available right now", { tone: "info" });
      return;
    }
    router.push(routes.customer.cart(order.id));
  };
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.rule,
      }}
    >
      <Pressable
        onPress={() => open(order, shop)}
        accessibilityRole="link"
        accessibilityLabel={`${shop.name}, ${earlierLine(order)}, ${inr(order.total)}`}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text weight={600} numberOfLines={1}>
          {shop.name}
        </Text>
        <Text size={14} muted numberOfLines={2}>
          {earlierLine(order)}
        </Text>
        <Num size={17}>{inr(order.total)}</Num>
      </Pressable>
      <Button tone="out" size="sm" onPress={again}>
        {service ? "Book again" : "Reorder"}
      </Button>
    </View>
  );
}

import { View } from "react-native";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService, type Order, type Shop, type World } from "@shared/sync/model";
import { Arrive, Button, Chip, Flash, Headline, Screen, Seg, Text, toast } from "@/ui";
import { refresh, useAccount, useClock } from "@/sync";
import { routes } from "@/routes";
import { earlierLine, nowChip, splitOrders } from "@/screens/customer/account-data";
import { Loading, Nudge } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";
import { linesText } from "@/screens/customer/words";
import { OrderCard } from "@/screens/customer/shop-card";

const open = (order: Order, shop: Shop) => router.push(isService(shop.kind) ? routes.customer.booking(order.publicToken) : routes.customer.track(order.publicToken));

/** C21 Your orders (the Orders tab): in progress now (live), and earlier ones with Reorder or Book again. */
export default function MyOrders() {
  const { account } = useAccount();
  const { ready, world, orders } = useMyOrders();
  const now = useClock(30_000);
  const { now: current, earlier } = splitOrders(orders);

  return (
    <Screen pad={[52, 16, 0]} onRefresh={refresh}>
      <Headline size={30}>Your orders</Headline>
      <Seg
        items={["Orders", "Bookings"]}
        index={0}
        label="Orders or bookings"
        onChange={(i) => {
          if (i === 1) router.push(routes.customer.bookings);
        }}
        style={{ marginTop: 16 }}
      />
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
            return (
              <Arrive key={order.id} style={{ marginTop: i ? 12 : 8 }}>
                <OrderCard
                  shop={shop}
                  live={i === 0}
                  onPress={() => open(order, shop)}
                  label={`${shop.name}, ${chip.text}, token ${order.token}`}
                  line={`Token ${order.token}, ${linesText(order.lines)}`}
                  chip={
                    <Flash id={order.id}>
                      <Chip tone={chip.tone}>{chip.text}</Chip>
                    </Flash>
                  }
                />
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
      {ready && earlier.length > 0 && (
        <View style={{ marginTop: 8, gap: 12 }}>
          {earlier.map((order) => {
            const shop = world.shops[order.shopId];
            if (!shop) return null;
            return <EarlierCard key={order.id} order={order} shop={shop} world={world} />;
          })}
        </View>
      )}
    </Screen>
  );
}

function EarlierCard({ order, shop, world }: { order: Order; shop: Shop; world: World }) {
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
    <OrderCard
      shop={shop}
      onPress={() => open(order, shop)}
      label={`${shop.name}, ${earlierLine(order)}, ${inr(order.total)}`}
      line={earlierLine(order)}
      total={order.total}
      action={
        <Button tone="out" size="sm" onPress={again}>
          {service ? "Book again" : "Reorder"}
        </Button>
      }
    />
  );
}

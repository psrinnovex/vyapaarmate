import { View } from "react-native";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr, time } from "@shared/sync/format";
import type { Order, Shop, World } from "@shared/sync/model";
import { Act, Arrive, Button, Card, Chip, Clay, color, Flash, Headline, LiveDot, Num, Seg, Slip, Screen, Text } from "@/ui";
import { refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { aheadOf, bookingsOf, dayMonth, servicesText, shortDate } from "@/screens/customer/account-data";
import { Loading, Nudge, Section } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";

/** C22 Bookings (Orders tab): upcoming clinic tokens (live) and salon slots, then past ones with Receipt and Book again. */
export default function MyBookings() {
  const { ready, world, orders } = useMyOrders();
  const now = useClock(30_000);
  const { all, upcoming, past } = bookingsOf(world, orders);

  return (
    <Screen pad={[52, 16, 0]} onRefresh={refresh}>
      <Headline size={30}>Orders</Headline>
      <Seg
        items={["Orders", "Bookings"]}
        index={1}
        label="Orders or bookings"
        onChange={(i) => {
          if (i === 0) router.dismissTo(routes.customer.orders);
        }}
        style={{ marginTop: 16 }}
      />
      {!ready ? <Loading /> : !all.length ? <Nudge text="No bookings yet. Book a salon or join a clinic queue and it shows here." /> : null}

      {ready && upcoming.length > 0 && <Section style={{ marginTop: 16 }}>Upcoming</Section>}
      {ready && upcoming.length > 0 && (
        <View style={{ marginTop: 8, gap: 12 }}>
          <LayoutAnimationConfig skipEntering>
            {upcoming.map((order) => {
              const shop = world.shops[order.shopId];
              return <Arrive key={order.id}>{order.slot ? <SlotCard order={order} shop={shop} /> : <QueueCard order={order} shop={shop} world={world} now={now} />}</Arrive>;
            })}
          </LayoutAnimationConfig>
        </View>
      )}

      {ready && past.length > 0 && <Section style={{ marginTop: 24 }}>Past</Section>}
      {ready && (
        <View style={{ marginTop: 8 }}>
          {past.map((order, i) => {
            const shop = world.shops[order.shopId];
            return (
              <View
                key={order.id}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "center",
                  paddingVertical: 12,
                  borderBottomWidth: i === past.length - 1 ? 0 : 1,
                  borderBottomColor: color.rule,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text lh={1.35} numberOfLines={1}>
                    {shop.name}
                  </Text>
                  <Text size={14} muted numberOfLines={2}>
                    {dayMonth(order.slot ?? order.createdAt)}, {servicesText(order)}, {order.status === "CANCELLED" ? "cancelled" : "done"}
                  </Text>
                </View>
                {order.status === "DELIVERED" && (
                  <Text>
                    <Act onPress={() => router.push(routes.customer.receipt(order.publicToken))}>Receipt</Act>
                  </Text>
                )}
                <Text>
                  <Act onPress={() => router.push(routes.customer.book(shop.slug))}>Book again</Act>
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

/** A clinic walk-in token: live place in the queue. */
function QueueCard({ order, shop, world, now }: { order: Order; shop: Shop; world: World; now: number }) {
  const ahead = aheadOf(world, order, now);
  const place = order.status === "PREPARING" ? "It's your turn" : ahead === 0 ? "You're next" : `${ahead} ahead of you`;
  return (
    <Slip style={{ padding: 16 }}>
      <Clay
        name="ticket"
        size={52}
        style={{
          position: "absolute",
          right: 12,
          bottom: 12,
          transform: [{ rotate: "-10deg" }],
        }}
      />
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
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            height: 28,
            paddingHorizontal: 10,
            borderRadius: 999,
            backgroundColor: color.doneBg,
          }}
        >
          <LiveDot size={8} />
          <Text size={13} weight={600} lh={1} color={color.done}>
            Queue live
          </Text>
        </View>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          gap: 8,
          marginTop: 8,
        }}
      >
        <Num size={36} lh={1.1}>
          Token {order.token}
        </Num>
        <Flash id={order.id}>
          <Text size={14} muted>
            {place}
          </Text>
        </Flash>
      </View>
      <Button size="sm" onPress={() => router.push(routes.customer.queue(shop.slug))} style={{ marginTop: 12 }}>
        See my place
      </Button>
    </Slip>
  );
}

/** A salon (or clinic) booking at a time. */
function SlotCard({ order, shop }: { order: Order; shop: Shop }) {
  const confirmed = order.status !== "NEW";
  const slot = order.slot ?? order.createdAt;
  return (
    <Card
      onPress={() => router.push(routes.customer.booking(order.publicToken))}
      accessibilityLabel={`${shop.name}, ${confirmed ? "confirmed" : "waiting to confirm"}, ${shortDate(slot)}, ${time(slot)}`}
      style={{ padding: 16 }}
    >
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
          <Chip tone={confirmed ? "ok" : "wait"}>{confirmed ? "Confirmed" : "Waiting to confirm"}</Chip>
        </Flash>
      </View>
      <Text style={{ marginTop: 4 }}>
        {shortDate(slot)}, {time(slot)}, {servicesText(order)}
      </Text>
      <Text size={14} muted>
        {inr(order.total)} {order.pay === "COMPLETED" ? "paid by UPI" : `at the ${shop.kind === "clinic" ? "clinic" : "salon"}`}
      </Text>
    </Card>
  );
}

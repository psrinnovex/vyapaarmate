import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, color, Headline, Screen, Skeleton, Text, toast } from "@/ui";
import { useBusinessId, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { useQuietAlerts } from "@/screens/business/live-alerts";
import { NewOrderBody } from "@/screens/business/new-order";
import { findOrder } from "@/screens/business/orders";

/** B15 New order as a page: who ordered what, Accept order or Decline with a reason. */
export default function NewOrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const client = useClient();
  useQuietAlerts();
  const order = shopId ? findOrder(world, shopId, String(id ?? "")) : null;
  const toCounter = () => (router.canGoBack() ? router.back() : router.replace(routes.business.counter));

  let body;
  if (!ready) body = <Skeleton h={300} r={18} style={{ marginTop: 120, opacity: 0.3 }} />;
  else if (!order)
    body = (
      <Centered title="No new orders" text="New orders ring here the moment a customer places them">
        <Button full onPress={toCounter}>
          Back to the counter
        </Button>
      </Centered>
    );
  else if (order.status !== "NEW")
    body = (
      <Centered title={`Order #${order.token} is already ${order.status === "CANCELLED" ? "cancelled" : "accepted"}`} text="Someone answered it on another screen">
        <Button full onPress={() => router.replace(routes.business.order(order.id))}>
          {`Open order #${order.token}`}
        </Button>
        <Button tone="out" full onPress={toCounter}>
          Back to the counter
        </Button>
      </Centered>
    );
  else
    body = (
      <NewOrderBody
        order={order}
        world={world}
        onAccept={() => {
          if (client.mutate("order.status", { orderId: order.id, status: "ACCEPTED" }).ok) toast(`Order #${order.token} accepted`, { tone: "ok" });
          toCounter();
        }}
        onDecline={() => router.replace(routes.business.cancelOrder(order.id))}
      />
    );

  return (
    <Screen night pad={[64, 20, 0]} scroll={false} contentStyle={{ paddingBottom: 28 }}>
      {body}
    </Screen>
  );
}

function Centered({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <View style={{ paddingVertical: 40, alignItems: "center", gap: 8 }}>
      <Headline size={30} color={color.paper} center>
        {title}
      </Headline>
      <Text muted center>
        {text}
      </Text>
      <View style={{ alignSelf: "stretch", gap: 8, marginTop: 8 }}>{children}</View>
    </View>
  );
}

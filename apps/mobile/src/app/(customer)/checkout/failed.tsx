import { View } from "react-native";
import { router } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { isService } from "@shared/sync/model";
import { Button, Clay, Headline, Num, Panel, Reveal, Screen, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { orderKey } from "@/screens/customer/data";
import { doneHref } from "@/screens/customer/actions";
import { useTarget } from "@/screens/customer/hooks";
import { Empty, KeyValue, Loading, TitleBar } from "@/screens/customer/kit";
import { setCheckout } from "@/screens/customer/store";

/**
 * C10 Payment failed: the order is held at the shop for ten minutes, unpaid. Try again (C08),
 * pay at the counter, or cancel it (C15).
 */
export default function Failed() {
  const t = useTarget();
  if (!t.ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  const { shop, order, checkout } = t;
  if (!shop || !order)
    return (
      <Screen back>
        <Empty title="Nothing is waiting for payment" text="Your orders are paid or set to pay at the counter" href={routes.customer.orders} action="See your orders" clay="receipt" />
      </Screen>
    );
  const key = orderKey(order);
  const service = isService(shop.kind);
  const counter = shop.kind === "clinic" ? "Pay at the clinic" : shop.kind === "salon" ? "Pay at the salon" : "Pay at the counter";
  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={() => router.replace(routes.customer.pay(key))}>
            Try again
          </Button>
          <Button
            size="lg"
            tone="out"
            full
            onPress={() => {
              setCheckout({ held: null, failedAt: null });
              toast(`Pay ${inr(order.total)} when you collect it`, { tone: "ok" });
              if (router.canDismiss()) router.dismissAll();
              router.push(doneHref(shop, key, !order.slot && service));
            }}
          >
            {counter}
          </Button>
          <Button size="sm" tone="ghost" full onPress={() => router.push(routes.customer.cancel(key))}>
            {service ? "Cancel booking" : "Cancel order"}
          </Button>
        </>
      }
    >
      <TitleBar title="Pay" back={routes.customer.pay(key)} />
      <Reveal>
        <Clay name="cross_mark" size={72} style={{ marginTop: 16 }} />
      </Reveal>
      <Headline size={32} style={{ marginTop: 20 }}>
        The payment didn&apos;t go through
      </Headline>
      <Text style={{ marginTop: 12 }}>
        Your UPI app said: <Text weight={700}>declined by your bank</Text>. Your {service ? "booking" : "order"} #{order.token} is held for 10 minutes.
      </Text>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 20 }}>
        <Text size={14} lh={1.5}>
          If money left your account anyway, it comes back to the same account by itself, usually within a day. You don&apos;t need to do anything.
        </Text>
      </Panel>
      <View style={{ marginTop: 16 }}>
        <KeyValue k="Amount" v={<Num size={17}>{inr(order.total)}</Num>} />
        <KeyValue k="To" v={shop.upi} />
        <KeyValue k="Tried at" v={time(checkout.failedAt ?? order.createdAt)} />
      </View>
    </Screen>
  );
}

import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr, plural, time } from "@shared/sync/format";
import { cleanPhone, isService, phonePattern } from "@shared/sync/model";
import { Button, color, Icon, Night, Num, Panel, Rule, Screen, Text } from "@/ui";
import { SYNC_MODE, useAccount, useClient } from "@/sync";
import { routes } from "@/routes";
import { cartType, linesList, orderKey, shortDate, typePhrase } from "@/screens/customer/data";
import { doneHref, placeOrder } from "@/screens/customer/actions";
import { useTarget } from "@/screens/customer/hooks";
import { Empty, Loading, TitleBar } from "@/screens/customer/kit";

/**
 * C08 Pay: the amount and whose UPI ID it goes to, "Pay with a UPI app" (C09), or pay at the
 * counter (the order goes to the shop unpaid). `order` pays an order already at the shop.
 */
export default function Pay() {
  const { order: orderParam } = useLocalSearchParams<{ order?: string }>();
  const client = useClient();
  const { account } = useAccount();
  const t = useTarget(orderParam);
  const [busy, setBusy] = useState(false);

  if (!t.ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  const { shop, order, q, checkout, cart } = t;
  if (!shop || (!order && !q?.count))
    return (
      <Screen back>
        <Empty title="Nothing to pay for" text="Your cart is empty and no order is waiting for payment" />
      </Screen>
    );
  if (!order && (checkout.name.trim().length < 2 || !phonePattern.test(cleanPhone(checkout.phone))))
    return (
      <Screen back>
        <Empty title="Add your details first" text="The shop needs your name and mobile number before you pay" href={routes.customer.checkout} action="Add my details" />
      </Screen>
    );

  const service = isService(shop.kind);
  const amount = order ? order.total : (q?.total ?? 0);
  const counter = shop.kind === "clinic" ? "Pay at the clinic" : shop.kind === "salon" ? "Pay at the salon" : "Pay at the counter";
  const when = service
    ? cart.queue
      ? "today's queue"
      : cart.slot
        ? `${shortDate(cart.slot)}, ${time(cart.slot)}`
        : "a time to choose"
    : cart.later
      ? `${typePhrase(cartType(shop, cart.type))} at ${time(cart.later)}`
      : `${typePhrase(cartType(shop, cart.type))} now`;
  const summary = order
    ? `${service ? "Booking" : "Order"} #${order.token}, ${linesList(order.lines, 2)}`
    : q
      ? service
        ? `${q.lines.map((l) => l.item.name).join(", ")}, ${when}`
        : `Order of ${plural(q.count, "item")}, ${when}`
      : "";

  const payLater = () => {
    if (order) {
      router.replace(doneHref(shop, orderKey(order), false));
      return;
    }
    setBusy(true);
    const queue = cart.queue;
    const r = placeOrder(client, shop, cart, "CASH", false);
    setBusy(false);
    if (r.ok) {
      if (router.canDismiss()) router.dismissAll();
      router.push(doneHref(shop, r.key, queue));
    }
  };

  return (
    <Screen>
      <TitleBar title="Pay" back={order ? doneHref(shop, orderKey(order), false) : routes.customer.checkout} />
      <Night style={{ borderRadius: 18, padding: 20, marginTop: 12 }}>
        <Text size={14} muted>
          You pay {shop.name}
        </Text>
        <Num size={56} lh={1} style={{ marginTop: 8 }} accessibilityLabel={`${inr(amount)} to ${shop.name}`}>
          {inr(amount)}
        </Num>
        <Text size={14} style={{ marginTop: 12 }}>
          {summary}
        </Text>
        <Rule style={{ marginVertical: 16 }} />
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Icon name="shield" size={18} color={color.paper} />
          <Text size={14} style={{ flex: 1 }}>
            To{" "}
            <Text size={14} weight={700}>
              {shop.upi}
            </Text>
            , name checked: {shop.name}
          </Text>
        </View>
      </Night>
      <Button size="lg" full style={{ marginTop: 20 }} onPress={() => router.push(routes.customer.waiting(order ? orderKey(order) : undefined))}>
        Pay with a UPI app
      </Button>
      <Text size={14} muted center style={{ marginTop: 12 }}>
        Opens the UPI apps on your phone with the amount filled in
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 }}>
        <Rule style={{ flex: 1 }} />
        <Text size={14} muted>
          or
        </Text>
        <Rule style={{ flex: 1 }} />
      </View>
      {SYNC_MODE !== "demo" && account && !account.phone && shop.kind !== "clinic" ? (
        // Signed in with an email code: the number on the order was typed, not checked.
        <Panel style={{ marginTop: 20, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text size={14} lh={1.5}>
            Paying at the counter needs a phone number checked with a code. Pay by UPI above
          </Text>
        </Panel>
      ) : (
        <Button tone="out" full busy={busy} style={{ marginTop: 20 }} onPress={payLater}>
          {counter}
        </Button>
      )}
      <Panel style={{ marginTop: 24, paddingVertical: 16, paddingHorizontal: 16, gap: 8 }}>
        <Text size={14} lh={1.5}>
          <Text size={14} weight={700}>
            Where your money goes:
          </Text>{" "}
          straight to the shop&apos;s bank account through UPI. VyapaarMate never holds it.
        </Text>
        <Text size={14} lh={1.5}>
          The shop confirms your payment when it arrives. If it fails, your bank returns the money, usually within a day.
        </Text>
        {SYNC_MODE === "demo" && (
          <Text size={14} lh={1.5} muted>
            Demo: payments are simulated. No UPI app opens and no money moves.
          </Text>
        )}
      </Panel>
    </Screen>
  );
}

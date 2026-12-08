import { useState } from "react";
import { View } from "react-native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService } from "@shared/sync/model";
import { Button, Headline, Panel, Sheet, Skeleton, Text, toast } from "@/ui";
import { useClient, useClock } from "@/sync";
import { routes } from "@/routes";
import { canCancel } from "@/screens/customer/data";
import { cancelByCustomer } from "@/screens/customer/actions";
import { useOrder } from "@/screens/customer/hooks";
import { Choices } from "@/screens/customer/kit";
import { setCheckout } from "@/screens/customer/store";

const reasons = ["I ordered by mistake", "I want to change items", "It's taking too long", "Something else"] as const;

/** C15 Cancel: a sheet over the order. Why, what happens to a UPI payment, then order.cancel. */
export default function Cancel() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const client = useClient();
  const { ready, order, shop } = useOrder(key);
  const now = useClock(30_000);
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState<string>(reasons[0]);
  const [busy, setBusy] = useState(false);
  const service = shop ? isService(shop.kind) : false;
  const word = service ? "booking" : "order";
  const orderHref = service ? routes.customer.booking(key) : routes.customer.track(key);

  const close = (then?: Href) => {
    setOpen(false);
    setTimeout(() => {
      if (then) {
        if (router.canDismiss()) router.dismissAll();
        router.navigate(then);
      } else if (router.canGoBack()) router.back();
      else router.replace(orderHref);
    }, 230);
  };

  const body = () => {
    if (!ready || !order || !shop) {
      return (
        <View style={{ gap: 12 }}>
          <Skeleton h={30} w={220} />
          <Skeleton h={200} />
        </View>
      );
    }
    if (!canCancel(order, service, now)) {
      const done = order.status === "CANCELLED";
      return (
        <>
          <Headline size={26}>{done ? `This ${word} is already cancelled` : `${shop.name} is already on it`}</Headline>
          <Text size={15} muted style={{ marginTop: 8 }}>
            {done ? "Nothing more to do" : service ? `It's less than two hours away. Call ${shop.name} to change it now.` : `You can cancel until the shop accepts it. Call ${shop.name} to change it now.`}
          </Text>
          <View style={{ gap: 8, marginTop: 16 }}>
            {!done && order.status !== "DELIVERED" && (
              <Button tone="ink" size="lg" full icon="phone" onPress={() => void Linking.openURL(`tel:+91${shop.phone}`)}>
                {`Call ${shop.name}`}
              </Button>
            )}
            <Button tone="out" size="lg" full onPress={() => close()}>
              {`Back to the ${word}`}
            </Button>
          </View>
        </>
      );
    }
    return (
      <>
        <Headline size={26}>
          Cancel {word} #{order.token}?
        </Headline>
        <Text size={15} muted style={{ marginTop: 8 }}>
          {service ? "You can cancel up to two hours before" : "You can cancel until the shop accepts it"}
        </Text>
        <Choices label="Why are you cancelling?" options={reasons.map((r) => ({ value: r, title: r }))} value={reason} onChange={setReason} style={{ marginTop: 16 }} />
        {order.pay === "COMPLETED" && order.method === "UPI" && (
          <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
            <Text size={14} lh={1.5}>
              You paid {inr(order.total)} by UPI. {shop.name} sends it back to the same UPI account, and we message you on WhatsApp when they do.
            </Text>
          </Panel>
        )}
        {order.pay === "COMPLETED" && order.method === "ONLINE" && (
          <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
            <Text size={14} lh={1.5}>
              You paid {inr(order.total)} online. It goes back to the account that paid by itself, and we message you on WhatsApp.
            </Text>
          </Panel>
        )}
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button
            tone="danger"
            size="lg"
            full
            busy={busy}
            haptic="warning"
            onPress={async () => {
              setBusy(true);
              const r = await cancelByCustomer(client, order, reason.startsWith("I ") ? reason : reason.charAt(0).toLowerCase() + reason.slice(1), service, now);
              setBusy(false);
              // A refusal already shows as a toast (the sync engine's notice).
              if (!r.ok) return;
              setCheckout({ held: null, failedAt: null });
              toast(`${service ? "Booking" : "Order"} #${order.token} cancelled`, { tone: "ok" });
              close(service ? routes.customer.bookings : routes.customer.orders);
            }}
          >
            {`Cancel ${word}`}
          </Button>
          <Button tone="out" size="lg" full onPress={() => close()}>
            {`Keep my ${word}`}
          </Button>
        </View>
      </>
    );
  };

  return (
    <Sheet open={open} onClose={() => close()} label={`Cancel ${word}`}>
      {body()}
    </Sheet>
  );
}

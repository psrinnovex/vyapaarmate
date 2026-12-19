import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { Act, Button, Chip, color, Night, Num, Panel, Screen, Skeleton, Text, toast } from "@/ui";
import { SYNC_MODE, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { KeyValue, Missing, TitleBar } from "@/screens/business/parts";
import { useOps } from "@/screens/business/ops-store";

const UNDO_MS = 10 * 60_000;

/**
 * B27 Payment: one confirmed payment (amount, who confirmed it and when, the UPI reference) with
 * Undo confirmation and Report a problem. Opened from Money, the counter's Received card and alerts.
 */
export default function PaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(30_000);
  const shop = shopId ? world.shops[shopId] : undefined;
  const payment = id ? world.payments[id] : undefined;
  const order = payment ? world.orders[payment.orderId] : undefined;
  const tap = order ? ops.taps[order.id] : undefined;
  const upi = payment?.method === "UPI";
  const online = payment?.method === "ONLINE";

  const undo = () => {
    if (!payment) return;
    const at = tap?.at ?? payment.at;
    if (now - at > UNDO_MS) toast("It's been more than 10 minutes. Ask a manager to correct this payment.", { tone: "info" });
    else toast(SYNC_MODE === "demo" ? "Demo: confirmed payments stay confirmed for now. Undo comes with live payments." : "A confirmed payment can't be undone here yet, write to us in Help and we correct it", { tone: "info" });
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" tone="out" full onPress={undo} disabled={!payment}>
            Undo confirmation
          </Button>
          <Button size="sm" tone="ghost" full onPress={() => router.push(routes.business.help)}>
            Report a problem
          </Button>
        </>
      }
    >
      <TitleBar title="Payment" backTo={routes.business.money as string} />
      {!ready || !shop ? (
        <>
          <Skeleton h={124} r={16} style={{ marginTop: 8 }} />
          <Skeleton h={152} style={{ marginTop: 16 }} />
        </>
      ) : !payment || payment.shopId !== shop.id ? (
        <Missing text="We couldn't find this payment. It may be from another day." back="Back to money" onBack={() => router.replace(routes.business.money)} />
      ) : (
        <>
          <Night style={{ borderRadius: 16, padding: 16, marginTop: 8 }}>
            <Text size={14} color={color.nightMuted}>
              {upi ? "UPI" : online ? "Online" : "Cash"} from {payment.payer}
            </Text>
            <Num size={48} lh={1.05} color={color.signal}>
              {inr(payment.amount)}
            </Num>
            <Text size={14}>{tap ? `Confirmed by ${tap.by}, ${time(tap.at)}` : upi ? `Paid by UPI, ${time(payment.at)}` : online ? `Paid online, ${time(payment.at)}` : `Cash taken, ${time(payment.at)}`}</Text>
          </Night>
          <View style={{ marginTop: 16 }}>
            <KeyValue k="Order">
              {order ? (
                <Text size={15}>
                  <Act weight={700} onPress={() => router.push(routes.business.order(order.id))}>
                    #{order.token}
                  </Act>
                </Text>
              ) : (
                `#${payment.token}`
              )}
            </KeyValue>
            <KeyValue k="To">{upi ? shop.upi || "Your UPI ID" : online ? "Your payment account" : "Your cash drawer"}</KeyValue>
            <KeyValue k={upi ? "UPI reference" : "Reference"}>
              <Num size={16}>{payment.ref || "None"}</Num>
            </KeyValue>
            <KeyValue k="Reached your bank">{upi ? "Straight away, by UPI" : online ? "When your payment account settles it" : "Not by bank: cash at the counter"}</KeyValue>
            <KeyValue k="How it was confirmed">{tap ? "Received tap on this phone" : upi ? "Payment message from the customer's UPI app" : online ? "Automatically, by the payment gateway" : "Cash taken tap at the counter"}</KeyValue>
            {payment.status === "REFUNDED" && (
              <KeyValue k="Status">
                <Chip tone="bad">Refunded</Chip>
              </KeyValue>
            )}
          </View>
          <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
            <Text size={14} lh={1.5}>
              Check the UPI reference in your bank app if you&apos;re unsure. Confirmed by mistake? Undo within 10 minutes; after that, a manager can.
            </Text>
          </Panel>
        </>
      )}
    </Screen>
  );
}

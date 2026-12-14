import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService } from "@shared/sync/model";
import { Button, ErrorText, Field, haptic, Screen, Text, toast } from "@/ui";
import { useClient } from "@/sync";
import { routes } from "@/routes";
import { ticketRef } from "@/screens/customer/account-data";
import { dayMonth } from "@/screens/customer/data";
import { useOrder } from "@/screens/customer/hooks";
import { Choices, TitleBar } from "@/screens/customer/kit";
import { OrderGate } from "@/screens/customer/order-parts";

const problems = ["Items missing or wrong", "I paid but the shop says it didn't arrive", "Charged twice", "The shop was closed", "Something else"] as const;

/** C16 Report a problem: what went wrong and a note; ticket.open sends it to the shop and VyapaarMate support. */
export default function Report() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const client = useClient();
  const { ready, order, shop, refused, missing } = useOrder(key);
  const [reason, setReason] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;
  const service = isService(shop.kind);

  const send = () => {
    if (!reason) {
      haptic.error();
      setError("Choose what went wrong.");
      return;
    }
    const r = client.mutate("ticket.open", { orderId: order.id, subject: reason, detail: detail.trim() });
    if (!r.ok) return; // The refusal shows as a toast.
    haptic.success();
    toast(`Report sent. Your ticket is ${ticketRef(`tk_${r.id}`)}.`, { tone: "ok", ms: 4500 });
    router.replace(routes.customer.help);
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" full onPress={send} haptic="none">
            Send report
          </Button>
          <Text size={13} muted center>
            You get a ticket number now and a reply within 24 hours
          </Text>
        </>
      }
    >
      <TitleBar title="Report a problem" back={service ? routes.customer.booking(key) : routes.customer.track(key)} />
      <Text size={14} muted style={{ marginTop: 4 }}>
        {service ? "Booking" : "Order"} #{order.token} from {shop.name}, {dayMonth(order.createdAt)}, {inr(order.total)}
      </Text>
      <Text weight={700} style={{ marginTop: 20 }}>
        What went wrong?
      </Text>
      <Choices
        label="What went wrong?"
        options={problems.map((p) => ({ value: p, title: p }))}
        value={reason}
        onChange={(v) => {
          setReason(v);
          setError(null);
        }}
        style={{ marginTop: 12 }}
      />
      {error ? <ErrorText style={{ marginTop: 8 }}>{error}</ErrorText> : null}
      <Field
        label="Tell us more (optional)"
        value={detail}
        onChangeText={setDetail}
        placeholder="For example, paid at 12:40 from my SBI account, ref 433912877001."
        multiline
        rows={2}
        maxLength={500}
        returnKeyType="send"
        submitBehavior="blurAndSubmit"
        onSubmitEditing={send}
        style={{ marginTop: 16 }}
      />
    </Screen>
  );
}

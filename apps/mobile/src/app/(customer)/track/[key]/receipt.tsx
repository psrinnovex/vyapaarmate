import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService, type Order, type Payment, type Shop } from "@shared/sync/model";
import { Button, color, Headline, IconButton, Num, Rule, Screen, Slip, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { useOrder } from "@/screens/customer/hooks";
import { KeyValue, TitleBar } from "@/screens/customer/kit";
import { OrderGate } from "@/screens/customer/order-parts";
import { money, receiptHtml, receiptOf } from "@/screens/customer/receipt";
import { shareFile } from "@/screens/customer/share-file";

/**
 * C14 Receipt: the shop's tax invoice for food and kirana; a payment receipt for clinics and
 * salons (C14 clinic). Shared as a file with expo-sharing (it opens in a browser to print or save).
 */
export default function Receipt() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const { ready, order, shop, refused, missing, world } = useOrder(key);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;
  const payment = Object.values(world.payments).find((p) => p.orderId === order.id && p.status !== "FAILED") ?? null;
  const back = isService(shop.kind) ? routes.customer.booking(key) : routes.customer.track(key);
  const share = () =>
    void shareFile(
      `${receiptOf(shop, order, payment).number.replace(/\//g, "-")}.html`,
      receiptHtml(shop, order, payment),
      "text/html",
      "public.html",
      `${shop.name}, order #${order.token}: ${inr(order.total)}. ${receiptOf(shop, order, payment).paid}`,
    ).catch(() => toast("The receipt didn't share. Try again.", { tone: "bad" }));
  if (isService(shop.kind)) return <ServiceReceipt order={order} shop={shop} payment={payment} back={back} onShare={share} />;
  return <TaxInvoice order={order} shop={shop} payment={payment} back={back} onShare={share} />;
}

type Props = { order: Order; shop: Shop; payment: Payment | null; back: ReturnType<typeof routes.customer.track>; onShare: () => void };

function TaxInvoice({ order, shop, payment, back, onShare }: Props) {
  const r = receiptOf(shop, order, payment);
  const line = (k: string, v: number, style?: object) => (
    <View style={[{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }, style]}>
      <Text size={13}>{k}</Text>
      <Num size={13}>{money(v)}</Num>
    </View>
  );
  return (
    <Screen bg={color.counter} pad={[48, 16, 0]}>
      <TitleBar
        title="Receipt"
        back={back}
        label="Back to the order"
        right={
          <Button tone="out" size="sm" icon="share" onPress={onShare}>
            Share
          </Button>
        }
      />
      <View style={{ backgroundColor: color.paper, borderRadius: 14, padding: 20, marginTop: 12 }}>
        <Headline size={20} center>
          {r.title}
        </Headline>
        <Text size={13} lh={1.45} center style={{ marginTop: 8 }}>
          <Text size={13} weight={700}>
            {shop.name}
          </Text>{" "}
          {r.seller}
          {"\n"}
          {shop.address}
          {r.ids ? `\n${r.ids}` : ""}
        </Text>
        <Dashed />
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <Text size={13}>{r.title === "Tax invoice" ? "Invoice" : r.title === "Receipt" ? "Receipt" : "Bill"} no. {r.number}</Text>
          <Text size={13}>{r.issued}</Text>
        </View>
        <Text size={13} lh={1.45}>
          Customer: {r.customer}
        </Text>
        <View style={{ flexDirection: "row", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.rule, marginTop: 12 }}>
          <Text size={13} weight={700} style={{ flex: 1 }}>
            Item{r.sac}
          </Text>
          <Text size={13} weight={700} style={{ width: 40, textAlign: "right" }}>
            Qty
          </Text>
          <Text size={13} weight={700} style={{ width: 80, textAlign: "right" }}>
            Amount
          </Text>
        </View>
        {r.lines.map((l, i) => (
          <View key={`${l.name}-${i}`} style={{ flexDirection: "row", paddingVertical: 8, ...(i === r.lines.length - 1 ? { borderBottomWidth: 1, borderBottomColor: color.rule } : null) }}>
            <Text size={13} style={{ flex: 1 }}>
              {l.name}
            </Text>
            <Text size={13} style={{ width: 40, textAlign: "right" }}>
              {l.qty}
            </Text>
            <Num size={13} style={{ width: 80, textAlign: "right" }}>
              {money(l.amount)}
            </Num>
          </View>
        ))}
        {order.discount > 0 && line(`Discount (${order.offerCode})`, -order.discount)}
        {order.deliveryFee > 0 && line("Delivery", order.deliveryFee)}
        {r.tax && (
          <>
            {line("Taxable value", r.taxable)}
            {line(`CGST ${r.rate}%`, r.cgst)}
            {line(`SGST ${r.rate}%`, r.sgst, { borderBottomWidth: 2, borderBottomColor: color.ink, paddingBottom: 8 })}
          </>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingVertical: 8, ...(r.tax ? null : { borderTopWidth: 2, borderTopColor: color.ink }) }}>
          <Text size={15} weight={700}>
            Total
          </Text>
          <Num size={18}>{money(order.total)}</Num>
        </View>
        <Text size={13} lh={1.45} style={{ marginTop: 8 }}>
          {r.paid}
        </Text>
        <Dashed />
        <Text size={13} lh={1.45} muted center>
          {r.footer}
        </Text>
      </View>
    </Screen>
  );
}

function ServiceReceipt({ order, shop, payment, back, onShare }: Props) {
  const r = receiptOf(shop, order, payment);
  const clinic = shop.kind === "clinic";
  return (
    <Screen>
      <TitleBar title="Receipt" back={back} right={<IconButton name="download" label="Share the receipt" onPress={onShare} />} />
      <Slip style={{ padding: 20, marginTop: 12 }}>
        <Headline size={24}>{shop.name}</Headline>
        <Text size={14} muted>
          {shop.address}
        </Text>
        <Rule style={{ marginVertical: 12 }} />
        <KeyValue k="Receipt" v={r.number} size={14} />
        <KeyValue k="Date" v={r.issued} size={14} />
        <KeyValue k="Token" v={<Num size={17}>{order.token}</Num>} size={14} />
        <KeyValue k={clinic ? "Patient" : "Customer"} v={order.customer} size={14} />
        <Rule style={{ marginVertical: 12 }} />
        <KeyValue k={clinic ? "Doctor" : "Salon"} v={clinic ? shop.owner : shop.name} size={14} />
        <KeyValue k={clinic ? "Consultation" : "Service"} v={order.lines.map((l) => l.name).join(", ")} size={14} />
        <Rule style={{ marginVertical: 12 }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text weight={700}>Fee</Text>
          <Num size={26}>{money(order.total)}</Num>
        </View>
        {clinic && (
          <Text size={13} muted style={{ marginTop: 8 }}>
            Healthcare service, exempt from GST
          </Text>
        )}
        <Text size={13} style={{ marginTop: 8 }}>
          {r.paid}
        </Text>
      </Slip>
      {clinic && (
        <Text size={13} muted style={{ marginTop: 12 }}>
          This is a payment receipt, not a prescription. Prescriptions come from your doctor.
        </Text>
      )}
    </Screen>
  );
}

function Dashed() {
  return <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: "#B9C0B5", marginVertical: 12 }} />;
}

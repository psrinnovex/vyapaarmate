import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { date, inr, phone } from "@shared/sync/format";
import { gstRateOf, type Shop } from "@shared/sync/model";
import { Button, Card, Chip, color, Headline, haptic, Muted, Num, Panel, Rule, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { refresh, SYNC_MODE, useBusinessId, useClock, useSnapshot } from "@/sync";
import { Choices, KeyValue, TitleBar } from "@/screens/business/parts";
import { billMonths, billNumbers, billsOf, billText, csvText, dayMonth, gstSummary, monthKey, shopRows, type Bill } from "@/screens/business/ops";
import { shareFile } from "@/screens/business/share-file";

const TYPES = ["All types", "Invoices and bills", "Credit notes"] as const;
const amountText = (paise: number) => (paise < 0 ? `₹-${(-paise / 100).toFixed(2)}` : `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/**
 * B29 Bills and invoices (phone layout): this month's tax invoices and credit notes, the GST
 * summary for the accountant, and the numbering. Open a bill to share it (WhatsApp, save, print).
 */
export default function Bills() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(60_000);
  const [month, setMonth] = useState(0);
  const [type, setType] = useState(0);
  const [picker, setPicker] = useState<"month" | "type" | null>(null);
  const [open, setOpen] = useState<Bill | null>(null);
  const shop = shopId ? world.shops[shopId] : undefined;

  const months = useMemo(() => billMonths(now), [now]);
  const numbers = shop ? billNumbers(shop, now) : null;
  const all = useMemo(() => {
    if (!shopId || !shop) return [];
    const { orders, payments } = shopRows(world, shopId);
    return billsOf(orders, payments, shop);
  }, [world, shopId, shop]);
  const shown = all.filter((b) => months[month] && monthKey(b.at) === months[month].key && (type === 0 || (type === 1 ? b.type !== "Credit note" : b.type === "Credit note")));
  const sum = gstSummary(shown);
  const rate = shop ? gstRateOf(shop) / 100 : 0;

  const exportAll = async () => {
    if (!shown.length) {
      toast("No bills to download for this filter", { tone: "info" });
      return;
    }
    const rows = [
      ["Number", "Date", "Type", "Customer", "Amount (₹)", "Taxable (₹)", "GST (₹)"],
      ...shown.map((b) => [b.no, date(b.at), b.type, b.customer, (b.amount / 100).toFixed(2), ((b.order.subtotal - b.order.discount) / 100).toFixed(2), (b.order.gst / 100).toFixed(2)]),
    ];
    try {
      await shareFile(`bills-${months[month]?.key ?? "month"}.csv`, csvText(rows), "text/csv", "Bills");
      toast("Shared the list as a spreadsheet (CSV), open a bill to share it on its own", { tone: "ok", ms: 5000 });
    } catch {
      haptic.error();
      toast("Couldn't share the list. Try again.", { tone: "bad" });
    }
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Bills and invoices" />
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Month: ${months[month]?.label}. Change`} onPress={() => setPicker("month")}>
          <Chip tone="ink">{months[month]?.label ?? "This month"}</Chip>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Type: ${TYPES[type]}. Change`} onPress={() => setPicker("type")}>
          <Chip tone={type ? "ink" : "plain"}>{TYPES[type]}</Chip>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Button size="sm" tone="out" icon="download" onPress={() => void exportAll()}>
          Download all
        </Button>
      </View>

      {!ready || !shop ? (
        <>
          <Skeleton h={56} style={{ marginTop: 16 }} />
          <Skeleton h={56} style={{ marginTop: 8 }} />
        </>
      ) : (
        <View style={{ marginTop: 8 }}>
          {shown.map((b, i) => (
            <Pressable
              key={b.no}
              onPress={() => setOpen(b)}
              accessibilityRole="button"
              accessibilityLabel={`${b.type} ${b.no}, ${b.customer}, ${inr(b.amount)}. Open`}
              style={({ pressed }) => ({
                flexDirection: "row",
                gap: 12,
                alignItems: "center",
                paddingVertical: 12,
                borderBottomWidth: i === shown.length - 1 ? 0 : 1,
                borderBottomColor: color.rule,
                backgroundColor: pressed ? color.counter : "transparent",
              })}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Num size={16}>{b.no}</Num>
                <Muted size={14} numberOfLines={1}>
                  {dayMonth(b.at)}, {b.type}, {b.customer}
                </Muted>
              </View>
              <Num size={16}>{amountText(b.amount)}</Num>
            </Pressable>
          ))}
          {!shown.length && <Muted style={{ marginTop: 8 }}>No bills in {months[month]?.label} for this filter. Bills appear here once orders are paid.</Muted>}
        </View>
      )}

      <Panel style={{ padding: 16, marginTop: 16 }}>
        <Headline size={20}>GST summary, {months[month]?.short ?? ""}</Headline>
        <View style={{ marginTop: 8 }}>
          <KeyValue k="Your GST type">{shop?.gstin ? (rate ? `Registered, GST ${rate}%` : "Registered, no GST on bills") : "Not registered, no GST charged"}</KeyValue>
          <KeyValue k="Taxable value">{inr(sum.taxable)}</KeyValue>
          <KeyValue k={`CGST ${rate / 2}%`}>{inr(sum.cgst)}</KeyValue>
          <KeyValue k={`SGST ${rate / 2}%`}>{inr(sum.sgst)}</KeyValue>
          <KeyValue k="Credit notes">{inr(sum.credits)}</KeyValue>
        </View>
        <Muted size={13} style={{ marginTop: 8 }}>
          For your GSTR-1 and GSTR-3B. Give this to your accountant; we don&apos;t file returns.
        </Muted>
      </Panel>
      <Card style={{ padding: 16, marginTop: 12, marginBottom: 8 }}>
        <Headline size={20}>Numbering</Headline>
        <View style={{ marginTop: 8 }}>
          <KeyValue k="Series">{numbers?.series ?? ""}</KeyValue>
          <KeyValue k="Next number">{numbers?.next ?? ""}</KeyValue>
          <KeyValue k="Next credit note">{numbers?.nextCredit ?? ""}</KeyValue>
        </View>
      </Card>

      <Sheet open={picker !== null} onClose={() => setPicker(null)} label={picker === "month" ? "Choose month" : "Choose type"} title={picker === "month" ? "Month" : "Type"}>
        <Choices
          items={picker === "month" ? months.map((m) => m.label) : [...TYPES]}
          index={picker === "month" ? month : type}
          onPick={(i) => {
            if (picker === "month") setMonth(i);
            else setType(i);
            setPicker(null);
          }}
        />
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)} label={open ? `${open.type} ${open.no}` : "Invoice"}>
        {open && shop && <Invoice bill={open} shop={shop} />}
      </Sheet>
    </Screen>
  );
}

function Invoice({ bill, shop }: { bill: Bill; shop: Shop }) {
  const o = bill.order;
  const credit = bill.type === "Credit note";
  const cgst = Math.round(o.gst / 2);
  const sign = credit ? "−" : "";
  const share = async () => {
    try {
      await shareFile(`${bill.no.replace(/\//g, "-")}.txt`, billText(bill, shop), "text/plain", bill.no);
    } catch {
      haptic.error();
      toast("Couldn't share the bill. Try again.", { tone: "bad" });
    }
  };
  return (
    <View>
      <Headline size={24}>{bill.type}</Headline>
      <Num size={18}>{bill.no}</Num>
      <View style={{ flexDirection: "row", gap: 16, justifyContent: "space-between", marginTop: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={14} weight={700}>
            {shop.legalName || shop.name}
          </Text>
          <Text size={14}>{shop.address}</Text>
          <Text size={14}>{shop.gstin ? `GSTIN ${shop.gstin}` : "Not registered under GST"}</Text>
          {shop.fssai ? <Text size={14}>FSSAI {shop.fssai}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text size={14}>Date {date(bill.at)}</Text>
          <Text size={14}>Order #{o.token}</Text>
          <Text size={14}>{o.customer}</Text>
          <Text size={14}>{phone(o.phone)}</Text>
        </View>
      </View>
      <Rule style={{ marginTop: 12 }} />
      {o.lines.map((l) => (
        <View key={l.itemId} style={{ flexDirection: "row", gap: 8, paddingVertical: 8 }}>
          <Text size={14} style={{ flex: 1 }}>
            {l.name} ×{l.qty}
          </Text>
          <Muted size={14}>{inr(l.price)}</Muted>
          <Text size={14} style={{ width: 80, textAlign: "right" }}>
            {inr(l.price * l.qty)}
          </Text>
        </View>
      ))}
      <Rule />
      <View style={{ marginTop: 4 }}>
        <KeyValue k="Subtotal" size={14}>{`${sign}${inr(o.subtotal)}`}</KeyValue>
        {o.discount > 0 && <KeyValue k={`Discount ${o.offerCode}`} size={14}>{`−${inr(o.discount)}`}</KeyValue>}
        {o.gst > 0 ? (
          <>
            <KeyValue k="Taxable value" size={14}>{`${sign}${inr(o.subtotal - o.discount)}`}</KeyValue>
            <KeyValue k={`CGST ${(o.gstBps ?? gstRateOf(shop)) / 200}%`} size={14}>{`${sign}${inr(cgst)}`}</KeyValue>
            <KeyValue k={`SGST ${(o.gstBps ?? gstRateOf(shop)) / 200}%`} size={14}>{`${sign}${inr(o.gst - cgst)}`}</KeyValue>
          </>
        ) : null}
        {o.deliveryFee > 0 && <KeyValue k="Delivery" size={14}>{`${sign}${inr(o.deliveryFee)}`}</KeyValue>}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 2, borderTopColor: color.ink }}>
        <Text weight={700}>{credit ? "Refunded" : "Total"}</Text>
        <Num size={20}>
          {sign}
          {inr(o.total)}
        </Num>
      </View>
      <Muted size={13} style={{ marginTop: 8 }}>
        {credit ? `Against ${o.billNo ? `bill ${o.billNo}` : `the bill for order #${o.token}`}. ${o.cancelReason ? `Reason: ${o.cancelReason}.` : ""}` : `Paid by ${o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "online payment" : "cash"}.`}
        {SYNC_MODE === "demo" ? " Demo invoice: not a real tax document." : ""}
      </Muted>
      <Button size="lg" full icon="share" onPress={() => void share()} style={{ marginTop: 16 }}>
        Share bill
      </Button>
    </View>
  );
}

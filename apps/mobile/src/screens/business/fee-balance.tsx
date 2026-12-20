import { useState } from "react";
import { View } from "react-native";
import { FEE_PER_ORDER, TOPUP_CHOICES, ordersLeft, type FeeState } from "@shared/billing/fees";
import { inr } from "@shared/sync/format";
import { Button, Card, color, Muted, Num, Seg, Skeleton, Text, toast } from "@/ui";
import { useAccount } from "@/sync";
import { billing, openPayment } from "@/sync/billing";

/**
 * The business's prepaid VyapaarMate balance for per-order fees, live from the shop row, and a top-up
 * the owner pays online (UPI, card or net banking on the gateway's page). The balance, the GST invoice
 * and paused online orders update the moment the payment goes through.
 */
export function FeeCard({ fees }: { fees: FeeState | null | undefined }) {
  const { account } = useAccount();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(1);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  if (!fees) return null;
  const left = ordersLeft(fees);
  const amount = TOPUP_CHOICES[pick];

  const start = () => {
    setOpen(true);
    if (online !== null) return;
    billing
      .fees()
      .then((f) => {
        setOnline(!!f.online);
        setPhone(f.payee?.phone ?? null);
      })
      .catch(() => setOnline(false));
  };
  const pay = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const started = await billing.topUp(amount);
      await openPayment(started.url);
      const seen = await billing.topup(started.id);
      if (seen.status === "paid") {
        toast(`${inr(seen.total)} added to your VyapaarMate balance`, { tone: "ok" });
        setOpen(false);
      } else if (seen.status === "created") {
        toast("Waiting for your bank, your balance updates by itself when it goes through", { tone: "info", ms: 6000 });
      } else {
        toast(seen.failure ?? "The payment didn't go through, nothing was charged", { tone: "bad", ms: 6000 });
      }
    } catch (e) {
      toast((e as Error).message, { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ padding: 16, marginTop: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight={600}>VyapaarMate balance</Text>
          <Muted size={13}>{fees.paused ? "Online orders are paused until you top up" : `Covers about ${left} more online ${left === 1 ? "order" : "orders"}`}</Muted>
        </View>
        <Num size={24} style={fees.paused ? { color: color.alert } : undefined}>
          {inr(fees.balance)}
        </Num>
      </View>
      {account?.role !== "owner" ? null : !open ? (
        <Button size="sm" tone={fees.paused || left < 10 ? "signal" : "out"} onPress={start}>
          Top up
        </Button>
      ) : online === null ? (
        <Skeleton h={44} r={10} />
      ) : online ? (
        <>
          <Seg items={TOPUP_CHOICES.map((a) => inr(a))} index={pick} onChange={setPick} label="Top-up amount" />
          <Muted size={13}>About {Math.floor(amount / FEE_PER_ORDER)} online orders, GST invoice included</Muted>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button busy={busy} onPress={() => void pay()} style={{ flex: 1 }}>
              {`Pay ${inr(amount)} online`}
            </Button>
            <Button tone="out" onPress={() => setOpen(false)}>
              Cancel
            </Button>
          </View>
        </>
      ) : (
        <Muted size={14}>{`Online top-ups aren't on yet, top up from Money on vyapaarmate.com${phone ? ` or call us on ${phone}` : ""}`}</Muted>
      )}
    </Card>
  );
}

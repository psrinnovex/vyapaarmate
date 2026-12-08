import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Chip, Text, toast } from "@/ui";
import { billing, openPayment } from "@/sync/billing";
import { routes } from "@/routes";

type Account = Awaited<ReturnType<typeof billing.account>>;

/**
 * B44 on real data, as the website's gateway-card.tsx: the Pro lane. The shop connects its own
 * Cashfree account; then customers can pay online and orders show Paid when the money arrives.
 */
export function GatewayCard() {
  const [state, setState] = useState<Account | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    billing
      .account()
      .then((a) => live && setState(a))
      .catch(() => live && setState({ status: "none", autoConfirm: false }));
    billing
      .summary()
      .then((s) => live && setPlan(s.plan))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [version]);
  if (!state) return null;
  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await billing.connect();
      await openPayment(url);
      setVersion((v) => v + 1);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      await billing.disconnect();
      toast("Disconnected. Customers pay your UPI ID again.", { tone: "ok" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const active = state.status === "active";
  return (
    <Card style={{ padding: 16, marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text weight={600}>Payments checked automatically</Text>
        <Chip tone={active ? "ok" : state.status === "suspended" ? "bad" : undefined}>
          {active ? "On" : state.status === "onboarding" ? "Setting up" : state.status === "suspended" ? "Paused" : "Pro"}
        </Chip>
      </View>
      <Text size={14} style={{ marginTop: 4 }}>
        {active
          ? "Customers can pay by UPI, card or netbanking through your own Cashfree account. Orders show Paid as soon as the money arrives, and cancelled orders are refunded automatically."
          : state.status === "onboarding"
            ? "Finish Cashfree's set-up: PAN, Aadhaar and your bank account. Until then customers pay your UPI ID."
            : state.status === "suspended"
              ? "Cashfree paused this account. Customers pay your UPI ID until it is sorted out with Cashfree."
              : "Connect your own Cashfree account. The money settles to your bank, never to us. Cashfree charges 0% on your first ₹20 lakh until 31 March 2027, then 1.95% + GST."}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {active ? (
          <Button tone="out" size="sm" busy={busy} onPress={() => void disconnect()}>
            Disconnect
          </Button>
        ) : plan === "pro" ? (
          <>
            <Button tone="signal" size="sm" busy={busy} onPress={() => void connect()}>
              {state.status === "onboarding" ? "Continue set-up" : "Connect Cashfree"}
            </Button>
            {state.status === "onboarding" ? (
              <Button tone="ghost" size="sm" onPress={() => setVersion((v) => v + 1)}>
                Check again
              </Button>
            ) : null}
          </>
        ) : (
          <Button tone="out" size="sm" onPress={() => router.push(routes.business.settings.changePlan)}>
            Comes with Pro
          </Button>
        )}
      </View>
    </Card>
  );
}

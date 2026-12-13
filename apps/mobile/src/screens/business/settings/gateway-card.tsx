import { useEffect, useRef, useState } from "react";
import { Linking, TextInput, View } from "react-native";
import { date } from "@shared/sync/format";
import { Act, Button, Card, Chip, ErrorText, Field, haptic, Muted, Sheet, Text, toast } from "@/ui";
import { billing, type GatewayAccount } from "@/sync/billing";
import { KeyLines } from "@/screens/business/forms";

const SIGN_UP = "https://merchant.cashfree.com/merchants/signup";
const NONE: GatewayAccount = { status: "none", mode: null, appId: null, checkedAt: null, site: "", autoConfirm: false };

const appIdCheck = (v: string) => (!v.trim() ? "Add the App ID" : /^[A-Za-z0-9_-]{6,80}$/.test(v.trim()) ? null : "Copy the App ID exactly as Cashfree shows it");
const secretCheck = (v: string) => (!v.trim() ? "Add the secret key" : /^[A-Za-z0-9_\-.]{8,200}$/.test(v.trim()) ? null : "Copy the secret key exactly as Cashfree shows it");

/**
 * B44 on real data, as the website's gateway-card.tsx: the shop's own Cashfree account, on every
 * plan. The owner pastes the App ID and secret key from their own Cashfree dashboard; customers then
 * pay online into that account, orders show Paid by themselves and cancelled orders are refunded
 * through it. VyapaarMate holds no gateway account for the shop's money.
 */
export function GatewayCard() {
  const [state, setState] = useState<GatewayAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [appId, setAppId] = useState("");
  const [secret, setSecret] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const secretRef = useRef<TextInput>(null);
  useEffect(() => {
    let live = true;
    billing
      .account()
      .then((a) => live && setState(a))
      .catch(() => live && setState(NONE));
    return () => {
      live = false;
    };
  }, []);
  if (!state) return null;

  const start = () => {
    setAppId("");
    setSecret("");
    setTried(false);
    setError(null);
    setOpen(true);
  };
  const save = async () => {
    setTried(true);
    if (busy) return;
    if (appIdCheck(appId) || secretCheck(secret)) return haptic.error();
    setBusy(true);
    setError(null);
    try {
      setState(await billing.connect({ appId: appId.trim(), secret: secret.trim() }));
      setOpen(false);
      setSecret("");
      haptic.success();
      toast("Cashfree connected. Customers can pay online now", { tone: "ok" });
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      setState(await billing.disconnect());
      toast("Keys removed. Customers pay your UPI ID again", { tone: "ok" });
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  const active = state.status === "active";
  const paused = state.status === "suspended";
  return (
    <Card style={{ padding: 16, marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text weight={600} style={{ flex: 1 }}>
          Payments checked automatically
        </Text>
        {active && state.mode === "sandbox" ? <Chip tone="wait">Test keys</Chip> : null}
        <Chip tone={active ? "ok" : paused ? "bad" : undefined}>{active ? "On" : paused ? "Paused" : "Off"}</Chip>
      </View>
      <Text size={14} style={{ marginTop: 4 }}>
        {active
          ? "Customers can pay by UPI, card or netbanking into your own Cashfree account. Orders show Paid as soon as the money arrives, and cancelled orders are refunded automatically."
          : paused
            ? "Cashfree refused your saved keys, so customers pay your UPI ID for now. Add your current keys to turn it back on."
            : "Connect your own Cashfree account and customers can pay by UPI, card or netbanking. Orders show Paid by themselves, refunds go back automatically, and the money settles to your bank, never to us."}
      </Text>
      {active || paused ? (
        <View style={{ marginTop: 8 }}>
          <KeyLines lines={[["Cashfree App ID", state.appId ?? ""], ...(state.checkedAt ? ([["Checked with Cashfree", date(state.checkedAt)]] as [string, string][]) : [])]} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <Button tone={active ? "out" : "signal"} size="sm" onPress={start}>
          {active || paused ? "Replace keys" : "Add your Cashfree keys"}
        </Button>
        {active || paused ? (
          <Button tone="ghost" size="sm" busy={busy} onPress={() => void remove()}>
            Remove keys
          </Button>
        ) : null}
      </View>
      <Sheet open={open} onClose={() => setOpen(false)} label="Your Cashfree keys" title="Your Cashfree keys">
        <View style={{ gap: 12 }}>
          <View style={{ gap: 8 }}>
            <Text size={14}>
              1. <Act onPress={() => void Linking.openURL(SIGN_UP)}>Sign up at Cashfree</Act> with your business PAN and bank account. Cashfree checks your KYC, usually within a few
              working days.
            </Text>
            <Text size={14}>2. In Cashfree&apos;s dashboard, switch to Production, open Developers, then API keys, and generate your keys.</Text>
            <Text size={14}>
              3. Open Developers, then Whitelisting, and add <Text weight={600}>{state.site}</Text> as your website, so the payment page opens for your customers.
            </Text>
            <Text size={14}>4. Paste the App ID and secret key below.</Text>
          </View>
          <Field
            label="App ID"
            value={appId}
            onChangeText={setAppId}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="next"
            onSubmitEditing={() => secretRef.current?.focus()}
            error={tried ? appIdCheck(appId) : null}
          />
          <Field
            ref={secretRef}
            label="Secret key"
            value={secret}
            onChangeText={setSecret}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            error={tried ? secretCheck(secret) : null}
          />
          <Muted size={13}>
            We check the keys with Cashfree before saving. The secret key is stored encrypted and is never shown again. Cashfree charges its own fee on each payment; VyapaarMate takes
            nothing from it.
          </Muted>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button size="lg" full busy={busy} onPress={() => void save()} haptic="none">
            Check and save
          </Button>
          <Button tone="ghost" full onPress={() => setOpen(false)}>
            Cancel
          </Button>
        </View>
      </Sheet>
    </Card>
  );
}

import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Act, Button, Card, Chip, Field, haptic, Muted, Screen, Sheet, Switch, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { bankFor, CHECKS } from "@/screens/business/checks";
import { DockButton, Note, TitleHead } from "@/screens/business/forms";
import { legalNameOf, upiNameOf } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/** B05 Getting paid: the business UPI ID (checked with a ₹1 test), cash, and Cashfree for Pro. */
export default function RegisterBank() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const [sheet, setSheet] = useState(false);
  const upiRef = useRef<TextInput>(null);
  if (!loaded) return <JoinLoading />;

  const upiProblem = CHECKS.upi(d.upi);
  const submit = () => {
    setTried(true);
    if (upiProblem) {
      haptic.error();
      upiRef.current?.focus();
      return;
    }
    goStep(routes.business.join.documents);
  };

  return (
    <Screen pad={[48, 18, 0]} dock={<DockButton onPress={submit}>Continue</DockButton>}>
      <TitleHead title="Getting paid" back={d.kind === "clinic" ? routes.business.join.legalClinic : routes.business.join.legal} step={5} />
      <Field
        ref={upiRef}
        label="Your business UPI ID" placeholder="yourshop@okaxis"
        value={d.upi}
        onChangeText={(upi) => joinStore.set({ upi: upi.trim() })}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="next"
        onSubmitEditing={submit}
        post={!upiProblem ? <Chip tone="ok" icon="check">Name matched</Chip> : undefined}
        error={tried ? upiProblem : null}
        style={{ marginTop: 16 }}
      />
      <Text size={14} muted style={{ marginTop: 8 }} accessibilityLiveRegion="polite">
        {!upiProblem ? (
          <>
            We sent ₹1 to it; the name came back as <Text weight={600} color="#000">{upiNameOf(d)}</Text>. Not you?{" "}
            <Act onPress={() => upiRef.current?.focus()}>Change</Act>
          </>
        ) : (
          "We send ₹1 to it and check the name it comes back with"
        )}
      </Text>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
        <View style={{ flex: 1 }}>
          <Text weight={600} lh={1.35}>
            Accept cash at the counter
          </Text>
          <Muted size={14}>Customers can choose Pay at the counter</Muted>
        </View>
        <Switch on={d.cash} onChange={(cash) => joinStore.set({ cash })} label="Accept cash at the counter" />
      </View>
      <Card style={{ padding: 16, marginTop: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text weight={600}>Automatic confirmation</Text>
          {d.cashfree ? <Chip tone="ok">Connected</Chip> : <Chip>Pro</Chip>}
        </View>
        <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
          {d.cashfree
            ? `Payments confirm by themselves. Settles to ${d.cashfree.bank} ••${d.cashfree.account}, the next working day.`
            : "Connect your own Cashfree account and payments confirm themselves, with cards and netbanking too. Money still settles to your bank, not to us."}
        </Text>
        {d.cashfree ? (
          <Button
            tone="out"
            size="sm"
            style={{ marginTop: 12 }}
            onPress={() => {
              const before = d.cashfree;
              joinStore.set({ cashfree: null });
              toast("Cashfree disconnected", { action: { label: "Undo", onPress: () => joinStore.set({ cashfree: before }) } });
            }}
          >
            Disconnect
          </Button>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <Button tone="ink" size="sm" onPress={() => setSheet(true)}>
              Connect now
            </Button>
            <Button tone="out" size="sm" onPress={() => toast("Connect it any time from Settings, Getting paid", { tone: "info" })}>
              Connect Cashfree later
            </Button>
          </View>
        )}
      </Card>
      <Note style={{ marginTop: 12 }}>Customers pay your UPI ID directly. You tap Received when the money shows in your bank app, and the order says Confirmed by shop.</Note>
      <CashfreeSheet open={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
}

/** Connecting Cashfree (Pro): the settlement bank account, checked by IFSC. Demo: nothing is connected for real. */
function CashfreeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [holder, setHolder] = useState(() => legalNameOf(joinStore.get()));
  const [account, setAccount] = useState("");
  const [again, setAgain] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const accountRef = useRef<TextInput>(null);
  const againRef = useRef<TextInput>(null);
  const ifscRef = useRef<TextInput>(null);
  const bank = bankFor(ifsc);
  const errors = {
    holder: CHECKS.name(holder),
    account: CHECKS.account(account),
    again: again.replace(/\D/g, "") !== account.replace(/\D/g, "") ? "The two account numbers don't match." : null,
    ifsc: CHECKS.ifsc(ifsc),
  };
  const show = (key: keyof typeof errors) => (tried ? errors[key] : null);
  const connect = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) {
      haptic.error();
      return;
    }
    setBusy(true);
    setTimeout(() => {
      joinStore.set({ cashfree: { holder, account: account.replace(/\D/g, "").slice(-4), ifsc: ifsc.toUpperCase(), bank: bank ?? "" } });
      setBusy(false);
      haptic.success();
      onClose();
      toast("Cashfree connected. Payments will confirm by themselves.", { tone: "ok" });
    }, 1200);
  };
  return (
    <Sheet open={open} onClose={onClose} label="Connect Cashfree" title="Connect Cashfree">
      <View style={{ gap: 12 }}>
        <Muted size={14} style={{ marginTop: -4 }}>
          Where Cashfree sends your money, the next working day. Demo: nothing is connected for real.
        </Muted>
        <Field label="Account holder" placeholder="Name on the bank account" value={holder} onChangeText={setHolder} autoComplete="name" next={accountRef} error={show("holder")} />
        <Field ref={accountRef} label="Account number" placeholder="Account number" value={account} onChangeText={(t) => setAccount(t.replace(/\D/g, ""))} keyboardType="number-pad" next={againRef} returnKeyType="next" error={show("account")} />
        <Field ref={againRef} label="Account number again" placeholder="Type it again" value={again} onChangeText={(t) => setAgain(t.replace(/\D/g, ""))} keyboardType="number-pad" next={ifscRef} returnKeyType="next" error={show("again")} />
        <Field
          ref={ifscRef}
          label="IFSC" placeholder="SBIN0001234"
          value={ifsc}
          onChangeText={(t) => setIfsc(t.toUpperCase().replace(/\s/g, ""))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={11}
          returnKeyType="done"
          onSubmitEditing={connect}
          hint={bank ? `${bank}, from the IFSC` : "On your cheque book or passbook"}
          error={show("ifsc")}
        />
        <Button size="lg" full busy={busy} onPress={connect} haptic="none">
          {busy ? "Connecting" : "Connect"}
        </Button>
        <Button tone="ghost" full onPress={onClose}>
          Not now
        </Button>
      </View>
    </Sheet>
  );
}

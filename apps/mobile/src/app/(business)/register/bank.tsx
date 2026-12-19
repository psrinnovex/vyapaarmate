import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Act, Card, Chip, Field, haptic, Muted, Screen, Switch, Text } from "@/ui";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { DockButton, Note, TitleHead } from "@/screens/business/forms";
import { upiNameOf } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/** B05 Getting paid: the business UPI ID (checked with a ₹1 test), cash, and the shop's own Cashfree account (added after approval). */
export default function RegisterBank() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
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
    <Screen pad={[48, 16, 0]} dock={<DockButton onPress={submit}>Continue</DockButton>}>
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
          <Chip>After approval</Chip>
        </View>
        <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
          Once your shop is approved, add your own Cashfree keys in Settings, Getting paid. Customers can then pay by UPI, card or netbanking, orders show Paid by themselves, and the
          money settles to your bank, never to us. It works on every plan.
        </Text>
      </Card>
      <Note style={{ marginTop: 12 }}>Until then, customers pay your UPI ID directly. You tap Received when the money shows in your bank app, and the order says Confirmed by shop.</Note>
    </Screen>
  );
}

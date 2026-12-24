import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { launchRegion, stateOf } from "@shared/billing/place";
import { MONTHLY_PRICE, nextPricesLine, rupees } from "@shared/billing/plans";
import { color, Field, haptic, Muted, Night, Screen, Text } from "@/ui";
import { SYNC_MODE, usePlatform } from "@/sync";
import { billing } from "@/sync/billing";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { ChoiceCards, DockButton, TitleHead } from "@/screens/business/forms";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

const remote = SYNC_MODE === "remote";

/**
 * B07 Choose a plan: Founding 100 Pro, Free or Growth, and the billing address. In the demo Growth
 * goes on to payment; on real data a paid plan is paid once the business is sent (B09, then B08),
 * and Founding 100 places are counted per launch region and given on registering, from that day.
 */
export default function RegisterPlan() {
  "use no memo"; // Reads what the team set, which the compiler can't see change.
  usePlatform();
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const [left, setLeft] = useState<Record<string, number> | null>(null);
  const addressRef = useRef<TextInput>(null);
  const gstinRef = useRef<TextInput>(null);
  useEffect(() => {
    if (!remote) return;
    let live = true;
    billing
      .founding()
      .then((f) => live && setLeft(f.left))
      .catch(() => live && setLeft({}));
    return () => {
      live = false;
    };
  }, []);
  if (!loaded) return <JoinLoading />;

  const region = launchRegion({ address: d.address, pincode: d.pincode, state: stateOf({ gstin: d.gstin, pincode: d.pincode }) });
  const places = remote ? (region && left ? (left[region] ?? 0) : 0) : 1;
  const founding = places > 0;
  const paid = d.plan === "growth" || (d.plan === "pro" && !founding);
  const errors = { address: CHECKS.addressWithPin(d.billingAddress), gstin: CHECKS.gstinOptional(d.billingGstin) };
  const label = paid ? (remote ? "Continue, pay after sending" : "Continue to payment") : d.plan === "free" ? "Start on Free" : "Start Pro free";
  const submit = () => {
    setTried(true);
    if (errors.address || errors.gstin) {
      haptic.error();
      (errors.address ? addressRef : gstinRef).current?.focus();
      return;
    }
    if (remote) {
      joinStore.set({ payPlan: d.plan === "pro" ? "pro" : "growth", payAfterRegister: paid, returnTo: null });
      goStep(routes.business.join.agreements);
      return;
    }
    if (d.plan === "growth") {
      joinStore.set({ payPlan: "growth", returnTo: null });
      goStep(routes.business.join.pay());
    } else goStep(routes.business.join.agreements);
  };

  return (
    <Screen pad={[48, 16, 0]} dock={<DockButton onPress={submit}>{label}</DockButton>}>
      <TitleHead title="Choose a plan" back={routes.business.join.documents} step={7} />
      <Muted size={14} style={{ marginTop: 8 }}>
        Prices per shop, before 18% GST. 0% commission.
      </Muted>
      {founding && (
        <Night style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.signal }} />
          {remote ? (
            <Text size={14} lh={1.4} style={{ flex: 1 }}>
              <Text weight={600}>{`Founding 100: ${places} places left here.`}</Text> Register now and Pro is free for three months from today, with a ₹0 invoice and no card. Then Free, unless you choose to stay.
            </Text>
          ) : (
            <Text size={14} lh={1.4} style={{ flex: 1 }}>
              <Text weight={600}>You&apos;re in the Founding 100.</Text> Pro is free for three months, no card. Then Free, unless you choose to stay.
            </Text>
          )}
        </Night>
      )}
      <ChoiceCards
        label="Plan"
        value={d.plan}
        onPick={(plan) => joinStore.set({ plan })}
        options={[
          {
            value: "pro",
            title: founding ? (
              <Text weight={600} lh={1.35}>
                Pro, free for three months
              </Text>
            ) : (
              <Text lh={1.35}>
                <Text weight={600}>Pro</Text>, {rupees(MONTHLY_PRICE.pro)} a month
              </Text>
            ),
            sub: "Unlimited orders, 10 staff phones, auto-confirmed payments, full Mitra",
          },
          {
            value: "free",
            title: (
              <Text lh={1.35}>
                <Text weight={600}>Free</Text>, ₹0
              </Text>
            ),
            sub: "100 orders a month, owner plus 1 counter screen, Mitra weekly",
          },
          {
            value: "growth",
            title: (
              <Text lh={1.35}>
                <Text weight={600}>Growth</Text>, {rupees(MONTHLY_PRICE.growth)} a month
              </Text>
            ),
            sub: "1,500 orders, 3 staff phones, Mitra daily plan",
          },
        ]}
      />
      {nextPricesLine() ? (
        <Muted size={14} style={{ marginTop: 8 }}>
          {nextPricesLine()}
        </Muted>
      ) : null}
      <Text weight={600} style={{ marginTop: 12 }}>
        For our invoice to you
      </Text>
      <Field
        ref={addressRef}
        label="Billing address" placeholder="12, 100 Feet Road, Indiranagar, Bengaluru 560038"
        value={d.billingAddress}
        onChangeText={(billingAddress) => joinStore.set({ billingAddress })}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        height={44}
        next={gstinRef}
        error={tried ? errors.address : null}
        style={{ marginTop: 4 }}
      />
      <Field
        ref={gstinRef}
        label="GSTIN (optional)"
        value={d.billingGstin}
        onChangeText={(t) => joinStore.set({ billingGstin: t.toUpperCase().replace(/\s/g, "") })}
        placeholder="Add to claim input tax credit"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={15}
        height={44}
        returnKeyType="next"
        onSubmitEditing={submit}
        error={tried ? errors.gstin : null}
        style={{ marginTop: 12 }}
      />
    </Screen>
  );
}

import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { COMPANY } from "@shared/company";
import { inr } from "@shared/sync/format";
import { Act, Button, FlashOnChange, haptic, Muted, Num, Rule, Screen, Seg, Slip, Text } from "@/ui";
import { routes } from "@/routes";
import { ChoiceCards, TitleHead } from "@/screens/business/forms";
import { addPeriod, demoPayment, PLAN_LABEL, priceFor } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, planStore, useJoin } from "@/screens/business/join/store";
import { LivePay } from "@/screens/business/settings/plan-live";
import { SYNC_MODE } from "@/sync";

/**
 * B08 Pay for a plan (Growth while registering; Pro or Growth from Plan and billing). Plan payment
 * isn't live on the server yet: as on the website this is a demo payment, said plainly, where no
 * money moves, and "Try a declined one" shows B08c.
 */
/** Real data pays through the server (plan-live.tsx); the demo keeps its simulated payment. */
export default function RegisterPay() {
  return SYNC_MODE === "remote" ? <LivePay /> : <DemoPay />;
}

function DemoPay() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const params = useLocalSearchParams<{ plan?: string; from?: string; cycle?: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const plan = params.plan === "pro" || params.plan === "growth" ? params.plan : null;
    const from = params.from === "plan" ? "plan" : null;
    if (plan || from) joinStore.set((cur) => ({ payPlan: plan ?? cur.payPlan, returnTo: from ?? cur.returnTo, cycle: params.cycle === "year" ? 1 : cur.cycle }));
  }, [params.plan, params.from, params.cycle]);

  if (!loaded) return <JoinLoading />;
  const plan = d.payPlan;
  const price = priceFor(plan, d.cycle);
  const cycle = d.cycle === 1 ? "year" : "month";

  const pay = () => {
    if (busy) return;
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      const now = joinStore.get();
      if (now.payFailNext) {
        haptic.error();
        joinStore.set({ payFailNext: false, failReason: now.payMethod === "autopay" ? "AutoPay mandate declined" : "Payment declined by your bank", payment: null });
        router.replace(routes.business.join.failed);
        return;
      }
      const payment = demoPayment(plan, now.cycle, now.payMethod, Date.now());
      haptic.success();
      joinStore.set({ payment, plan: plan === "growth" ? "growth" : now.plan });
      if (now.returnTo) planStore.set({ current: plan, cycle: payment.cycle, after: "keep", paidAt: payment.at, nextCharge: addPeriod(payment.at, payment.cycle) });
      router.replace(routes.business.join.paid);
    }, 1800);
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={pay} haptic="none" testID="pay">
            {busy ? "Approve it in your UPI app" : `Pay ${inr(price.total)}`}
          </Button>
          <Text size={13} muted center>
            {d.payFailNext ? "Demo: this payment will be declined. " : "Demo payment, no money moves. "}
            <Act onPress={() => joinStore.set({ payFailNext: !d.payFailNext })}>{d.payFailNext ? "Let it go through" : "Try a declined one"}</Act>
          </Text>
        </>
      }
    >
      <TitleHead title={`Pay for ${PLAN_LABEL[plan]}`} back={d.returnTo ? routes.business.settings.changePlan : routes.business.join.plan} />
      <Seg items={["Monthly", "Yearly, 2 months free"]} index={d.cycle} onChange={(i) => joinStore.set({ cycle: i })} label="Billing period" style={{ marginTop: 8 }} />
      <Slip style={{ padding: 16, marginTop: 16 }}>
        <Line left={`${PLAN_LABEL[plan]}, 1 ${cycle}`} right={inr(price.base).replace(/^(₹[\d,]+)$/, "$1.00")} />
        <Line left="GST 18%" right={inr(price.gst)} />
        <Rule style={{ marginVertical: 8 }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text weight={600}>Total</Text>
          <FlashOnChange value={price.total}>
            <Num size={30}>{inr(price.total)}</Num>
          </FlashOnChange>
        </View>
      </Slip>
      <Text weight={600} style={{ marginTop: 16 }}>
        How to pay
      </Text>
      <ChoiceCards
        label="How to pay"
        value={d.payMethod}
        first={8}
        onPick={(payMethod) => joinStore.set({ payMethod })}
        options={[
          { value: "autopay", title: <Text weight={600}>UPI AutoPay</Text>, sub: "Approve once in your UPI app. We message you 24 hours before each charge; cancel any time." },
          { value: "once", title: <Text weight={600}>Pay once by UPI</Text>, sub: `We remind you before the next ${cycle}` },
        ]}
      />
      <Muted size={13} style={{ marginTop: 12 }}>
        {`Billed by ${COMPANY.legalName}. GST invoice by email.`}
      </Muted>
    </Screen>
  );
}

function Line({ left, right }: { left: string; right: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
      <Muted size={15}>{left}</Muted>
      <Text size={15}>{right}</Text>
    </View>
  );
}

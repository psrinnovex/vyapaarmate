import { View } from "react-native";
import { router } from "expo-router";
import { Button, Headline, Reveal, Screen, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { DockButton, Note } from "@/screens/business/forms";
import { Bullet, JoinLoading, ResultMark, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/** B08c The payment didn't go through: nothing was charged; the shop stays on Free meanwhile. */
export default function RegisterPayFailed() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  if (!loaded) return <JoinLoading />;
  const back = d.returnTo;
  return (
    <Screen
      pad={[96, 16, 0]}
      dock={
        <>
          <DockButton onPress={() => router.replace(routes.business.join.pay())}>Try again</DockButton>
          <Button
            tone="ghost"
            size="sm"
            full
            onPress={() => {
              if (back) {
                joinStore.set({ returnTo: null });
                router.dismissTo(routes.business.settings.plan);
              } else {
                joinStore.set({ plan: "free" });
                toast("You're on Free. Change plan any time.", { tone: "info" });
                goStep(routes.business.join.agreements);
              }
            }}
          >
            {back ? "Keep my current plan" : "Stay on Free for now"}
          </Button>
        </>
      }
    >
      <Reveal>
        <ResultMark ok={false} />
      </Reveal>
      <Headline size={34} style={{ marginTop: 20 }}>
        The payment didn&apos;t go through
      </Headline>
      <Text style={{ marginTop: 8 }}>
        Your UPI app said: <Text weight={600}>{d.failReason || "AutoPay mandate declined"}</Text>. Nothing was charged.
      </Text>
      <Note style={{ marginTop: 20 }}>Your shop keeps working on Free while you sort this out. Orders, menu and customers are all kept.</Note>
      <Text weight={600} style={{ marginTop: 16 }}>
        Try
      </Text>
      <View style={{ gap: 4, marginTop: 4 }}>
        <Bullet>A different UPI app or bank account</Bullet>
        <Bullet>Pay once by UPI instead of AutoPay</Bullet>
      </View>
    </Screen>
  );
}

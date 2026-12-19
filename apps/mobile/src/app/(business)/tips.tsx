import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { arrive, Button, Card, Muted, Screen, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { TitleBar } from "@/screens/business/parts";
import { buildTips, type TipLink } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";

const target: Record<TipLink["to"], string> = {
  menu: routes.business.menu as string,
  customers: routes.business.customers as string,
  campaign: routes.business.campaignNew as string,
};

/**
 * B38 Tips: suggestions from the shop's own records (stock that sells out, customers without
 * Ready messages, regulars to remind), the same as on the website. Nothing changes unless the owner taps; Not useful hides one on this phone.
 */
export default function Tips() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(60_000);
  const reduce = useReduceMotion();
  const tips = shopId ? buildTips(world, shopId, now).filter((t) => !ops.tips.includes(t.id)) : [];

  const dismiss = (id: string) => {
    if (!shopId) return;
    setOps(shopId, (s) => ({ tips: [...s.tips, id] }));
    toast("Thanks. You'll see fewer tips like this.", { tone: "ok", action: { label: "Undo", onPress: () => setOps(shopId, (s) => ({ tips: s.tips.filter((x) => x !== id) })) } });
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Tips" />
      <Muted size={14} style={{ marginTop: 4 }}>
        From your own orders. Nothing is changed unless you tap.
      </Muted>
      {!ready ? (
        <>
          <Skeleton h={120} r={14} style={{ marginTop: 12 }} />
          <Skeleton h={120} r={14} style={{ marginTop: 12 }} />
        </>
      ) : (
        <LayoutAnimationConfig skipEntering>
          {tips.map((t) => (
            <Animated.View key={t.id} entering={reduce ? undefined : arrive.fade} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
              <Card style={{ padding: 16, marginTop: 12 }}>
                <Text weight={700}>{t.title}</Text>
                <Muted size={14} style={{ marginTop: 4 }}>
                  {t.why}
                </Muted>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <Button size="sm" tone="out" onPress={() => router.push(target[t.link.to] as never)}>
                    {t.label}
                  </Button>
                  <Button size="sm" tone="ghost" onPress={() => dismiss(t.id)}>
                    Not useful
                  </Button>
                </View>
              </Card>
            </Animated.View>
          ))}
          {!tips.length && <Muted style={{ marginTop: 16 }}>No tips right now. New ones come from tomorrow&apos;s orders.</Muted>}
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

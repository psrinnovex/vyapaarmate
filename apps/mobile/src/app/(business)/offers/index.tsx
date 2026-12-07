import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import type { Offer } from "@shared/sync/model";
import { Act, arrive, Button, Card, Muted, Num, Screen, Skeleton, Switch, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { TitleBar } from "@/screens/business/parts";
import { isoLabel } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";

/**
 * B32 Offers: the codes customers type at checkout, switched on and off live (offer.active; the
 * checkout sees the change at once). Rupee-off offers are kept on this phone, as on the website.
 */
export default function Offers() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const client = useClient();
  const ops = useOps(shopId);
  const reduce = useReduceMotion();
  const offers = Object.values(world.offers).filter((o) => o.shopId === shopId);

  const toggle = (o: Offer, on: boolean) => {
    if (!client.mutate("offer.active", { offerId: o.id, active: on }).ok) return;
    toast(`${o.code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onPress: () => client.mutate("offer.active", { offerId: o.id, active: !on }) } });
  };
  const toggleLocal = (code: string, on: boolean) => {
    if (!shopId) return;
    const set = (v: boolean) => setOps(shopId, (s) => ({ rupeeOffers: s.rupeeOffers.map((x) => (x.code === code ? { ...x, active: v } : x)) }));
    set(on);
    toast(`${code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onPress: () => set(!on) } });
  };
  const used = (code: string, uses: number, extra: string) => {
    const m = ops.offerMeta[code];
    return `Used ${uses} ${uses === 1 ? "time" : "times"}${extra}${m?.ends ? `, ends ${isoLabel(m.ends)}` : ""}`;
  };

  const cards = [
    ...[...ops.rupeeOffers].reverse().map((o) => ({ key: `l-${o.code}`, code: o.code, title: o.title, used: used(o.code, o.uses, ""), on: o.active, flip: (v: boolean) => toggleLocal(o.code, v) })),
    ...offers
      .slice()
      .reverse()
      .map((o) => ({
        key: o.id,
        code: o.code,
        title: o.title,
        used: used(o.code, o.uses, o.uses ? `, about ${inr(Math.round((o.uses * o.minOrder * o.percent) / 100 / 100) * 100)} given` : ""),
        on: o.active,
        flip: (v: boolean) => toggle(o, v),
      })),
  ];

  return (
    <Screen
      pad={[48, 20, 0]}
      onRefresh={refresh}
      dock={
        <Button size="lg" tone="ink" icon="plus" full onPress={() => router.push(routes.business.offerNew)}>
          New offer
        </Button>
      }
    >
      <TitleBar title="Offers" />
      <Muted size={14} style={{ marginTop: 4 }}>
        Codes customers type at checkout. You pay the discount; we take nothing.
      </Muted>
      {!ready ? (
        <>
          <Skeleton h={88} r={14} style={{ marginTop: 12 }} />
          <Skeleton h={88} r={14} style={{ marginTop: 12 }} />
        </>
      ) : (
        <LayoutAnimationConfig skipEntering>
          {cards.map((c) => (
            <Animated.View key={c.key} entering={reduce ? undefined : arrive.fromTop} layout={reduce ? undefined : arrive.layout}>
              <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Num size={18}>{c.code}</Num>
                  <Text size={14}>{c.title}</Text>
                  <Muted size={13}>{c.used}</Muted>
                </View>
                <Switch on={c.on} onChange={c.flip} label={c.code} />
              </Card>
            </Animated.View>
          ))}
          {!cards.length && <Muted style={{ marginTop: 16 }}>No offers yet. Make one, like 10% off breakfast for regulars.</Muted>}
          <Text size={14} style={{ marginTop: 16 }}>
            Tell customers about an offer:{" "}
            <Act weight={600} onPress={() => router.push(routes.business.campaigns)}>
              WhatsApp campaigns
            </Act>
          </Text>
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import { istDay, type Offer } from "@shared/sync/model";
import { offerDay, offerGiven, offerState, offerWords } from "@shared/sync/offers";
import { Act, arrive, Button, Card, Chip, Muted, Num, Screen, Skeleton, Switch, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { TitleBar } from "@/screens/business/parts";
import { setOps, useOps, type LocalOffer } from "@/screens/business/ops-store";

/**
 * B32 Offers: the codes customers type at checkout, switched on and off live (offer.active; the
 * checkout sees the change at once). Offers this phone saved before rupee offers, days and limits
 * were kept on the shop never reached customers: they are listed with Make live.
 */
export default function Offers() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const client = useClient();
  const ops = useOps(shopId);
  const reduce = useReduceMotion();
  const now = useClock(60_000);
  const today = istDay(now);
  const offers = Object.values(world.offers)
    .filter((o) => o.shopId === shopId)
    .sort((a, b) => Number(offerState(b, today) === "on") - Number(offerState(a, today) === "on") || b.uses - a.uses);

  const toggle = (o: Offer, on: boolean) => {
    if (!client.mutate("offer.active", { offerId: o.id, active: on }).ok) return;
    toast(`${o.code} ${on ? "is on" : "is off"}`, { tone: "ok", action: { label: "Undo", onPress: () => client.mutate("offer.active", { offerId: o.id, active: !on }) } });
  };
  const makeLive = (l: LocalOffer) => {
    if (!shopId) return;
    const m = ops.offerMeta[l.code];
    const days = m && m.ends >= today ? { starts: m.starts < today ? today : m.starts, ends: m.ends } : {};
    if (!client.mutate("offer.add", { shopId, code: l.code, title: "", percent: 0, rupees: Math.round(l.rupees * 100), minOrder: l.minOrder, ...days, perCustomer: m?.perCustomer ?? 0 }).ok) return;
    setOps(shopId, (s) => ({ rupeeOffers: s.rupeeOffers.filter((x) => x.code !== l.code) }));
    toast(`${l.code} is live. Customers can use it at checkout.`, { tone: "ok" });
  };
  const leftovers = ops.rupeeOffers.filter((l) => !offers.some((o) => o.code === l.code));
  const cards = offers.map((o) => {
    const state = offerState(o, today);
    const given = offerGiven(world.orders, o, now);
    return {
      key: o.id,
      code: o.code,
      title: offerWords(o, today),
      used: `Used ${o.uses} ${o.uses === 1 ? "time" : "times"}${given ? `, ${inr(given)} off in the last 14 days` : ""}`,
      chip: state === "later" ? `Starts ${offerDay(o.starts as string)}` : state === "ended" ? `Ended ${offerDay(o.ends as string)}` : "",
      on: o.active,
      flip: (v: boolean) => toggle(o, v),
    };
  });

  return (
    <Screen
      pad={[48, 16, 0]}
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
          {leftovers.map((l) => (
            <Card key={`l-${l.code}`} style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Num size={18}>{l.code}</Num>
                <Text size={14}>{l.title}</Text>
                <Muted size={13}>Saved on this phone only; customers can&apos;t use it yet</Muted>
              </View>
              <Button size="sm" tone="ghost" onPress={() => makeLive(l)}>
                Make live
              </Button>
            </Card>
          ))}
          {cards.map((c) => (
            <Animated.View key={c.key} entering={reduce ? undefined : arrive.fromTop} layout={reduce ? undefined : arrive.layout}>
              <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center" }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Num size={18}>{c.code}</Num>
                    {c.chip ? <Chip tone={c.chip.startsWith("Starts") ? "wait" : "plain"}>{c.chip}</Chip> : null}
                  </View>
                  <Text size={14}>{c.title}</Text>
                  <Muted size={13}>{c.used}</Muted>
                </View>
                <Switch on={c.on} onChange={c.flip} label={c.code} />
              </Card>
            </Animated.View>
          ))}
          {!cards.length && !leftovers.length && <Muted style={{ marginTop: 16 }}>No offers yet. Make one, like 10% off breakfast for regulars.</Muted>}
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

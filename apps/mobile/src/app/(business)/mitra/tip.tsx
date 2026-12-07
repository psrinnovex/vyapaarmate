import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { count, inr } from "@shared/sync/format";
import { Button, Card, Chip, Headline, Muted, Num, Panel, Screen, Skeleton, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { goBack } from "@/screens/business/parts";
import { priceTip } from "@/screens/mitra/engine";
import { Bullets, MitraHead, Title, useMitraData } from "@/screens/mitra/parts";
import { mitraStore, TWO_WEEKS } from "@/screens/mitra/store";
import { lower, share } from "@/screens/mitra/words";

/**
 * AI3 A tip with its reasons: a two-week price test for a low-priced item most orders have, with
 * the money it may add or lose worked out from the shop's own orders. Starting it changes nothing
 * by itself: the owner changes the price on the menu and Mitra compares the weeks (AI9).
 */
export default function MitraTip() {
  const { shopId, ready, now, mitra, scope, days } = useMitraData();
  const tip = useMemo(() => (scope ? priceTip(scope, days) : null), [scope, days]);
  const back = routes.business.mitra.today as string;
  const shown = tip && mitra.settings.pricesAndCombos && !((mitra.skipped[tip.id] ?? 0) > now) ? tip : null;
  const running = shown ? mitra.tests.find((t) => t.itemId === shown.itemId) : undefined;

  if (!ready) {
    return (
      <Screen pad={[48, 16, 0]}>
        <MitraHead title="Tip" backTo={back} />
        <Skeleton h={72} style={{ marginTop: 12 }} />
        <Skeleton h={120} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  if (!shown || !shopId) {
    return (
      <Screen pad={[48, 16, 0]} dock={<Button size="lg" full tone="out" onPress={() => goBack(back)}>Back to today&apos;s plan</Button>}>
        <MitraHead title="Tip" backTo={back} />
        <Text style={{ marginTop: 12 }} lh={1.5}>
          {!mitra.settings.pricesAndCombos
            ? "Price and combo tips are off in Mitra settings"
            : tip
              ? "You skipped this tip. Mitra suggests it again two weeks after you skipped it."
              : "No price tip right now. Mitra looks for a low-priced item that most orders have, and needs about 15 orders and 3 earlier days first."}
        </Text>
      </Screen>
    );
  }

  const store = mitraStore(shopId);
  const name = `${shown.name} ${inr(shown.from)} to ${inr(shown.to)}`;

  const start = () => {
    store.set((s) => ({ ...s, tests: [{ id: `t${Date.now()}`, name, itemId: shown.itemId, from: shown.from, to: shown.to, at: Date.now() }, ...s.tests.filter((t) => t.itemId !== shown.itemId)] }));
    toast(`Test started. Change ${lower(shown.name)} to ${inr(shown.to)} on your menu; Mitra compares the next two weeks.`, {
      tone: "ok",
      ms: 5000,
      action: { label: "Change price", onPress: () => router.push(routes.business.item(shown.itemId)) },
    });
    router.push(routes.business.mitra.tests);
  };

  const skip = () => {
    store.set((s) => ({ ...s, skipped: { ...s.skipped, [shown.id]: Date.now() + TWO_WEEKS } }));
    toast("Skipped. Mitra won't suggest this again for two weeks.", {
      action: {
        label: "Undo",
        onPress: () =>
          store.set((s) => {
            const skipped = { ...s.skipped };
            delete skipped[shown.id];
            return { ...s, skipped };
          }),
      },
    });
    goBack(back);
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          {running ? (
            <Button size="lg" full tone="out" onPress={() => router.push(routes.business.mitra.tests)}>
              See the running test
            </Button>
          ) : (
            <Button size="lg" full haptic="success" onPress={start} testID="start-test">
              Start the 2-week test
            </Button>
          )}
          <Button size="sm" full tone="ghost" onPress={skip}>
            Not now
          </Button>
        </>
      }
    >
      <MitraHead title="Tip" backTo={back} right={<Chip tone="wait">Estimate</Chip>} />
      <Chip style={{ marginTop: 4 }}>Price tests: Pro</Chip>
      <Headline size={30} lh={1.05} style={{ marginTop: 12 }}>
        Try {lower(shown.name)} at {inr(shown.to)} for two weeks
      </Headline>
      <Title style={{ marginTop: 16 }}>Why</Title>
      <Bullets
        style={{ marginTop: 8 }}
        items={[
          `${share(shown.part)} orders have ${lower(shown.name)}, at ${inr(shown.from)}`,
          `You sell about ${count(Math.round(shown.perDay))} a day, going by your last 7 days`,
          `${inr(shown.to - shown.from)} more is small next to your average bill of ${inr(Math.round(shown.ticket / 100) * 100)}`,
        ]}
      />
      <Card style={{ padding: 16, marginTop: 16 }}>
        <Muted size={13}>If fewer than 1 in 10 people skip {lower(shown.name)}</Muted>
        <Text style={{ marginTop: 4 }}>
          <Num size={20}>
            {inr(shown.gainLow)} to {inr(shown.gainHigh)}
          </Num>{" "}
          more a week
        </Text>
        <Muted size={13} lh={1.45} style={{ marginTop: 4 }}>
          {shown.lossMax ? `If 1 in 4 skip it, you could lose about ${inr(shown.lossMax)} a week. The test tells you which.` : "The test tells you which."}
        </Muted>
      </Card>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
        <Text size={14} lh={1.5}>
          How the test works: you change the price on your menu, Mitra compares the next two weeks with the two before, then tells you to keep it or go back.
        </Text>
      </Panel>
      <View style={{ height: 8 }} />
    </Screen>
  );
}

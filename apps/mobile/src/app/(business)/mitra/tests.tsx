import { View } from "react-native";
import { router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { Button, Chip, color, Muted, Panel, Screen, Text, type ChipTone } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { testProgress } from "@/screens/mitra/engine";
import { MitraHead, useMitraData } from "@/screens/mitra/parts";
import { shortDate } from "@/screens/mitra/words";

const VERDICT: Record<string, { tone: ChipTone; text: string }> = {
  early: { tone: "wait", text: "Too early to call" },
  keep: { tone: "ok", text: "Keep it" },
  back: { tone: "bad", text: "Go back" },
  unclear: { tone: "plain", text: "No clear effect" },
};

/**
 * AI9 Tests and results (the console page, in its phone layout): each test started from a tip, the
 * item's sales a day since it started against the two weeks before, and a verdict after 14 days.
 */
export default function MitraTests() {
  const { shopId, world, now, mitra } = useMitraData();
  const rows = shopId ? mitra.tests.map((t) => ({ t, p: testProgress(t, world, shopId, now) })) : [];
  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <Button size="lg" full tone="ink" icon="plus" onPress={() => router.push(routes.business.mitra.tip)}>
          New test
        </Button>
      }
    >
      <MitraHead title="Tests and results" backTo={routes.business.mitra.today as string} />
      <Muted size={14} lh={1.45} style={{ marginTop: 4 }}>
        Pro. Every tip you try is measured: the days after it started compared with the two weeks before.
      </Muted>
      <View style={{ marginTop: 8 }}>
        {rows.map(({ t, p }, i) => (
          <View key={t.id} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
            <View style={{ flex: 1 }}>
              <Text weight={600}>{t.name}</Text>
              <Muted size={14} lh={1.45}>
                {shortDate(istDay(t.at))}, {p.done ? "done" : `day ${p.day} of 14`}
              </Muted>
              <Text size={14} lh={1.45}>
                {p.words}
              </Text>
            </View>
            <Chip tone={VERDICT[p.verdict].tone}>{VERDICT[p.verdict].text}</Chip>
          </View>
        ))}
        {!rows.length ? (
          <Text lh={1.5} style={{ marginTop: 4 }}>
            No tests yet. Start one from a tip and Mitra measures it here.
          </Text>
        ) : null}
      </View>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          A verdict needs at least 2 weeks and enough orders. If the result could be luck, it says so.
        </Text>
      </Panel>
    </Screen>
  );
}

import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Muted, Panel, Screen, Skeleton, Text } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { accuracy, backtest } from "@/screens/mitra/engine";
import { Bullets, Figure, MitraHead, RangeBars, Title, useMitraData } from "@/screens/mitra/parts";
import { plural, shortDate, WEEKDAYS_SHORT } from "@/screens/mitra/words";
import { istDay } from "@shared/sync/model";

/**
 * AI6 How good is this: each of the last 14 days, the range Mitra would have given that morning
 * (from the days before it) against the real total, and how that compares with a simple guess.
 */
export default function MitraAccuracy() {
  const { ready, mitra, days } = useMitraData();
  const checks = useMemo(() => backtest(days, 14), [days]);
  const a = accuracy(checks);
  const dock = (
    <Button size="lg" full tone="out" onPress={() => router.push(routes.business.mitra.settings)}>
      Mitra settings
    </Button>
  );

  const better = a.naiveMiss === null ? null : a.miss < a.naiveMiss ? "Better than a simple guess." : a.miss === a.naiveMiss ? "About as good as a simple guess." : "Not better than a simple guess yet.";
  const guess = a.naiveKind === "week" ? "the same day last week" : "the day before's total";

  return (
    <Screen pad={[48, 16, 0]} dock={dock} onRefresh={refresh}>
      <MitraHead title="How good is this?" backTo={routes.business.mitra.today as string} />
      <Text size={15} lh={1.45} style={{ marginTop: 8 }}>
        Each green bar is the range Mitra gave in the morning. Each dot is what really happened.
      </Text>
      {!ready ? (
        <Skeleton h={148} r={14} style={{ marginTop: 12 }} />
      ) : checks.length ? (
        <>
          <Panel style={{ padding: 12, marginTop: 12 }}>
            <RangeBars
              height={124}
              boxWidth="70%"
              items={checks.map((c) => ({ label: WEEKDAYS_SHORT[c.weekday].slice(0, 2), low: c.low, high: c.high, actual: c.actual }))}
              accessibilityLabel={checks.map((c) => `${shortDate(c.day)}: range ${c.low} to ${c.high}, really ${c.actual}${c.inside ? "" : ", outside"}`).join(". ")}
            />
          </Panel>
          <Muted size={12} style={{ marginTop: 4 }}>
            Last {plural(checks.length, "day")}. Red dots fell outside the range.
          </Muted>
          <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
            <Figure label="Inside the range" value={`${a.inside} of ${a.n}`} sub="days" />
            <Figure label="Usual miss" value={plural(a.miss, "order")} sub="a day" />
          </View>
          {better ? (
            <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
              <Text size={14} lh={1.5}>
                <Text weight={600}>{better}</Text> Using {guess} would have missed by {plural(a.naiveMiss ?? 0, "order")} a day; this misses by {a.miss}.
              </Text>
            </Panel>
          ) : null}
        </>
      ) : (
        <Text style={{ marginTop: 12 }} lh={1.5}>
          Mitra checks each forecast once the day is over. The first check comes after 4 days of orders; so far it has {plural(days.length, "day")}.
        </Text>
      )}

      <Title style={{ marginTop: 16 }}>What it learns from</Title>
      <Bullets
        size={14}
        style={{ marginTop: 8 }}
        items={[
          days.length
            ? `Your own orders since ${shortDate(days[0].day)}${mitra.since ? ` (you cleared what Mitra learned on ${shortDate(istDay(mitra.since))})` : ""}. Forecasts get steadier after 4 weeks of orders.`
            : "Your own orders. Forecasts start after 3 days of orders.",
          "The day of the week and the hour of each order",
          "Not yet: festivals, holidays and the weather. A rainy day or a festival can move the real number.",
        ]}
      />
    </Screen>
  );
}

import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { offerState, offerWords } from "@shared/sync/offers";
import { count, inr } from "@shared/sync/format";
import { Button, Card, Chip, color, Icon, Muted, Screen, Skeleton, Text, type ChipTone } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { awayRegulars, lastWeek, nextDays, testProgress } from "@/screens/mitra/engine";
import { Figure, MitraChip, MitraHead, RangeBars, TipRow, Title, useMitraData } from "@/screens/mitra/parts";
import { speakTelugu } from "@/screens/mitra/speak";
import { addDays, plural, rangeLong, rangeWords, shortDate, WEEKDAYS, WEEKDAYS_SHORT, WEEKDAYS_TE } from "@/screens/mitra/words";

const VERDICT: Record<string, { tone: ChipTone; text: string }> = {
  early: { tone: "wait", text: "Waiting" },
  keep: { tone: "ok", text: "Worked" },
  back: { tone: "bad", text: "Go back" },
  unclear: { tone: "plain", text: "No clear effect" },
};

const change = (now: number, before: number, money: boolean) => {
  const d = now - before;
  const amount = money ? inr(Math.abs(d)) : count(Math.abs(d));
  return d === 0 ? "Same as the 7 days before" : `${d > 0 ? "+" : "−"}${amount} vs the 7 days before`;
};

/**
 * AI4 Your week: the last seven days' sales and orders against the seven before, what the owner's
 * tests and offers did, next week's forecast ranges, and regulars to bring back.
 */
export default function MitraWeek() {
  const { shopId, world, ready, now, mitra, scope, days } = useMitraData();
  const data = useMemo(() => {
    if (!scope || !shopId) return null;
    const today = istDay(now);
    const week = lastWeek(days, now);
    const ahead = nextDays(days, addDays(today, 1));
    const away = awayRegulars(scope).agreed.length;
    const offers = Object.values(world.offers).filter((o) => o.shopId === shopId && offerState(o, istDay(now)) === "on");
    const tests = mitra.tests.map((t) => ({ t, p: testProgress(t, world, shopId, now) }));
    return { week, ahead, away, offers, tests };
  }, [scope, shopId, days, now, world, mitra.tests]);

  const busiest = data?.ahead.filter((d) => d.forecast).sort((a, b) => (b.forecast?.mid ?? 0) - (a.forecast?.mid ?? 0))[0];
  const listen = () => {
    if (!data) return;
    const w = data.week;
    const parts = [`ఈ వారం అమ్మకాలు ${Math.round(w.sales / 100)} రూపాయలు, ఆర్డర్లు ${w.orders}.`];
    if (busiest) parts.push(`వచ్చే వారం ${WEEKDAYS_TE[busiest.weekday]} ఎక్కువ ఆర్డర్లు వచ్చే అవకాశం ఉంది. ఇది అంచనా మాత్రమే.`);
    speakTelugu(parts.join(" "));
  };

  const dock = (
    <Button size="lg" full tone="ink" icon="speaker" onPress={listen}>
      Listen in Telugu
    </Button>
  );

  if (!ready || !data) {
    return (
      <Screen pad={[48, 16, 0]} dock={dock}>
        <MitraHead title="Your week" backTo={routes.business.notifications as string} right={<MitraChip />} />
        <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
          <Skeleton w="48%" h={100} r={14} />
          <Skeleton w="48%" h={100} r={14} />
        </View>
        <Skeleton h={160} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const { week, ahead, away, offers, tests } = data;
  const changes = [
    ...tests.map(({ t, p }) => ({ key: t.id, title: t.name, why: p.done ? p.words : `Day ${Math.min(p.day, 14)} of 14. ${p.after === null ? "Too few days yet to tell" : p.words}`, chip: VERDICT[p.verdict] })),
    ...offers.map((o) => ({ key: o.id, title: `${o.code} offer`, why: `${offerWords(o, istDay(now))}. Used ${plural(o.uses, "time")} so far`, chip: { tone: "new" as ChipTone, text: "Running" } })),
  ];

  return (
    <Screen pad={[48, 16, 0]} dock={dock} onRefresh={refresh}>
      <MitraHead title="Your week" backTo={routes.business.notifications as string} right={<MitraChip />} />
      <Muted size={14} style={{ marginTop: 4 }}>
        {week.days.length ? rangeLong(week.days[0].day, week.days[week.days.length - 1].day) : rangeLong(week.from, week.to)}. On every plan; tests and campaign results on Pro.
      </Muted>
      <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
        <Figure label="Sales" value={inr(week.sales)} sub={week.prev ? change(week.sales, week.prev.sales, true) : week.days.length < 7 ? `From ${plural(week.days.length, "day")}` : "No week before to compare"} />
        <Figure label="Orders" value={count(week.orders)} sub={week.prev ? change(week.orders, week.prev.orders, false) : week.days.length < 7 ? `From ${plural(week.days.length, "day")}` : "No week before to compare"} />
      </View>

      <Title style={{ marginTop: 16 }}>What your changes did</Title>
      <View style={{ marginTop: 4 }}>
        {changes.length ? (
          changes.map((c, i) => <TipRow key={c.key} title={c.title} why={c.why} divider={i < changes.length - 1} right={<Chip tone={c.chip.tone}>{c.chip.text}</Chip>} />)
        ) : (
          <Muted size={14} style={{ marginTop: 4 }}>
            No tests or offers running. Start a test from a tip and it shows here.
          </Muted>
        )}
      </View>

      <Title style={{ marginTop: 16 }}>Next week</Title>
      {ahead.some((d) => d.forecast) ? (
        <>
          <View style={{ marginTop: 8 }}>
            <RangeBars
              height={88}
              items={ahead.map((d) => ({ label: WEEKDAYS_SHORT[d.weekday], low: d.forecast?.low ?? 0, high: d.forecast?.high ?? 0 }))}
              accessibilityLabel={`Forecast orders: ${ahead.map((d) => `${WEEKDAYS[d.weekday]} ${d.forecast ? rangeWords(d.forecast) : "no forecast"}`).join(", ")}`}
            />
          </View>
          <Muted size={12} style={{ marginTop: 4 }}>
            Forecast orders each day, low to high{busiest?.forecast ? `. Busiest: ${WEEKDAYS[busiest.weekday]} ${shortDate(busiest.day)}, ${rangeWords(busiest.forecast)}` : ""}
          </Muted>
        </>
      ) : (
        <Muted size={14} style={{ marginTop: 4 }}>
          Forecasts start after 3 earlier days of orders. So far Mitra has {plural(days.length, "day")}.
        </Muted>
      )}

      {mitra.settings.regularsAndOffers && away > 0 ? (
        <Card onPress={() => router.push(routes.business.mitra.regulars)} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, paddingHorizontal: 16, marginTop: 12 }} accessibilityLabel={`${plural(away, "regular")} haven't come in a week`}>
          <View style={{ flex: 1 }}>
            <Text weight={600}>{away === 1 ? "1 regular hasn't come in a week" : `${count(away)} regulars haven't come in a week`}</Text>
            <Muted size={13}>All agreed to offers</Muted>
          </View>
          <Icon name="users" size={22} color={color.ink} />
        </Card>
      ) : null}
    </Screen>
  );
}

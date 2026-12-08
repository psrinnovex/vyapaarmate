import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { inr } from "@shared/sync/format";
import { Button, Card, color, Headline, Muted, Num, Screen, Skeleton, Text } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { awayRegulars, forecastDay, heatmap, nextDays, prepPlan, priceTip } from "@/screens/mitra/engine";
import { MitraHead, RangeBars, useMitraData } from "@/screens/mitra/parts";
import { addDays, hourWord, lower, plural, rangeWords, roundRupees, share, WEEKDAYS, WEEKDAYS_SHORT, WEEKDAYS_TWO } from "@/screens/mitra/words";

/** Heat colour: leaf green, paler for fewer orders; grey where Mitra has no such day yet. */
const heat = (v: number | null, max: number) => (v === null || !max ? color.counter : `rgba(6,112,42,${(0.12 + 0.88 * (v / max)).toFixed(2)})`);

/**
 * AI8 Insights (the console page, in its phone layout): forecast ranges for the next 7 days, busy
 * hours by weekday, what to make ready for tomorrow, and the opportunities Mitra sees, each with
 * the money it may be worth.
 */
export default function MitraInsights() {
  const { shop, ready, now, mitra, scope, days } = useMitraData();
  const today = istDay(now);
  const data = useMemo(() => {
    if (!scope) return null;
    const tomorrow = addDays(today, 1);
    const f = forecastDay(days, tomorrow);
    const tip = priceTip(scope, days);
    const away = awayRegulars(scope).agreed;
    const bill = away.reduce((s, r) => s + r.customer.spent, 0) / Math.max(1, away.reduce((s, r) => s + r.customer.orders, 0));
    const third = Math.ceil(away.length / 3);
    return {
      ahead: nextDays(days, today),
      heat: heatmap(days, new Date(`${today}T12:00:00Z`).getUTCDay()),
      tomorrow: f,
      plan: prepPlan(scope, days, f),
      tip,
      away,
      back: { low: roundRupees(third * bill, 100, "down"), high: roundRupees(third * bill * 2, 100, "up") },
    };
  }, [scope, days, today]);

  if (!ready || !data || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <MitraHead title="Insights" backTo={routes.business.mitra.today as string} />
        <Skeleton h={160} r={14} style={{ marginTop: 16 }} />
        <Skeleton h={160} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  const s = mitra.settings;
  const tip = s.pricesAndCombos && data.tip && !((mitra.skipped[data.tip.id] ?? 0) > now) ? data.tip : null;
  const away = s.regularsAndOffers ? data.away : [];
  const span = days.length >= 28 ? "last 4 weeks" : `last ${plural(days.length, "day")}`;
  const peak = data.heat.peak;

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <MitraHead title="Insights" backTo={routes.business.mitra.today as string} />
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        <Button size="sm" tone="ink" icon="mic" onPress={() => router.push(routes.business.mitra.ask)}>
          Ask Mitra
        </Button>
        <Button size="sm" tone="out" onPress={() => router.push(routes.business.mitra.accuracy)}>
          Accuracy
        </Button>
      </View>
      <Muted size={14} lh={1.45} style={{ marginTop: 8 }}>
        Mitra for {shop.name}, on {shop.plan === "PRO" ? "Pro" : shop.plan === "GROWTH" ? "Growth" : "Free"}. Ranges show where the real number should land 8 days in 10.
      </Muted>

      <Headline size={22} style={{ marginTop: 20 }}>
        Orders, next 7 days
      </Headline>
      {data.ahead.some((d) => d.forecast) ? (
        <View style={{ marginTop: 12 }}>
          <RangeBars
            height={120}
            items={data.ahead.map((d) => ({ label: WEEKDAYS_SHORT[d.weekday], low: d.forecast?.low ?? 0, high: d.forecast?.high ?? 0, words: d.forecast ? rangeWords(d.forecast) : "" }))}
            wordsSize={11}
            accessibilityLabel={`Forecast orders: ${data.ahead.map((d) => `${WEEKDAYS[d.weekday]} ${d.forecast ? rangeWords(d.forecast) : "no forecast"}`).join(", ")}`}
          />
        </View>
      ) : (
        <Muted size={14} style={{ marginTop: 8 }}>
          Forecasts start after 3 earlier days of orders. So far Mitra has {plural(days.length, "day")}.
        </Muted>
      )}

      <Headline size={22} style={{ marginTop: 20 }}>
        Busy hours, {span}
      </Headline>
      {data.heat.hours.length ? (
        <>
          <View style={{ marginTop: 12, gap: 4 }} accessible accessibilityRole="image" accessibilityLabel={peak ? `Busy hours by weekday. ${WEEKDAYS[peak.weekday]} ${hourWord(peak.hour)} is your peak.` : "Busy hours by weekday"}>
            <View style={{ flexDirection: "row", gap: 4 }}>
              <View style={{ width: 44 }} />
              {data.heat.weekdays.map((w) => (
                <Muted key={w} size={11} center style={{ flex: 1 }}>
                  {WEEKDAYS_TWO[w]}
                </Muted>
              ))}
            </View>
            {data.heat.hours.map((h, r) => (
              <View key={h} style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                <Muted size={11} style={{ width: 44 }}>
                  {hourWord(h)}
                </Muted>
                {data.heat.cells[r].map((v, c) => (
                  <View key={c} style={{ flex: 1, height: 20, borderRadius: 4, backgroundColor: heat(v, data.heat.max) }} />
                ))}
              </View>
            ))}
          </View>
          <Muted size={13} style={{ marginTop: 8 }}>
            {peak ? `Darker means more orders. ${WEEKDAYS[peak.weekday]} ${hourWord(peak.hour)} is your peak.` : "Darker means more orders"}
          </Muted>
        </>
      ) : (
        <Muted size={14} style={{ marginTop: 8 }}>
          Busy hours show after the first day of orders
        </Muted>
      )}

      {s.prepAndStock ? (
        <>
          <Headline size={22} style={{ marginTop: 20 }}>
            Make ready for tomorrow
          </Headline>
          {data.plan.length ? (
            <View style={{ marginTop: 8 }}>
              {data.plan.map((p, i) => (
                <View key={p.itemId} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i < data.plan.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
                  <View style={{ flex: 1 }}>
                    <Text size={15} weight={600}>
                      {p.name}
                    </Text>
                    <Muted size={13} lh={1.4}>
                      Forecast {rangeWords(p)}. Sold out: {p.soldOut}
                    </Muted>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Muted size={12}>Suggested stock</Muted>
                    <Num size={20}>{p.suggested}</Num>
                  </View>
                  <Button size="sm" tone="out" onPress={() => router.push(routes.business.menu)} accessibilityLabel={`Set ${p.name} stock`}>
                    Set
                  </Button>
                </View>
              ))}
            </View>
          ) : (
            <Muted size={14} style={{ marginTop: 8 }}>
              {data.tomorrow ? "Too few orders with items yet. Mitra suggests amounts after about 8 orders." : "Amounts come with the first forecast"}
            </Muted>
          )}
        </>
      ) : null}

      <Headline size={22} style={{ marginTop: 20 }}>
        Opportunities
      </Headline>
      <View style={{ gap: 12, marginTop: 12 }}>
        {tip ? (
          <Card onPress={() => router.push(routes.business.mitra.tip)} style={{ padding: 16, gap: 4 }}>
            <Text weight={600}>
              Try {lower(tip.name)} at {inr(tip.to)}
            </Text>
            <Muted size={14}>
              {share(tip.part)} orders have it, now {inr(tip.from)}
            </Muted>
            <Text style={{ marginTop: 4 }}>
              <Num size={20}>
                {inr(tip.gainLow)} to {inr(tip.gainHigh)}
              </Num>{" "}
              more a week
            </Text>
          </Card>
        ) : null}
        {away.length ? (
          <Card onPress={() => router.push(routes.business.mitra.regulars)} style={{ padding: 16, gap: 4 }}>
            <Text weight={600}>Bring back {plural(away.length, "regular")}</Text>
            <Muted size={14}>All agreed to offers; none came in a week</Muted>
            {data.back.high ? (
              <Text style={{ marginTop: 4 }}>
                <Num size={20}>
                  {inr(data.back.low)} to {inr(data.back.high)}
                </Num>{" "}
                if a third come back once or twice
              </Text>
            ) : null}
          </Card>
        ) : null}
        {!tip && !away.length ? <Muted size={14}>No opportunities right now. New ones come from tomorrow&apos;s orders.</Muted> : null}
      </View>
    </Screen>
  );
}

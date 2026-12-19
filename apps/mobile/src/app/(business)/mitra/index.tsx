import { useMemo } from "react";
import { View } from "react-native";
import { Redirect, router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { Act, Button, color, FoodMark, Headline, Muted, Night, Num, Panel, Row, Screen, Skeleton, Text } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { backtest, chartHours, dayCompare, forecastDay, hourly, MIN_DAYS, prepPlan, readyBy, rush, rushWords } from "@/screens/mitra/engine";
import { Bars, InfoLine, MitraChip, MitraHead, Title, useMitraData } from "@/screens/mitra/parts";
import { GrowList, useGrowPlan } from "@/screens/mitra/grow";
import { daysBetween, hourNum, hourWord, longDate, moneyRange, oneLine, plural, rangeWords, WEEKDAYS } from "@/screens/mitra/words";

/**
 * AI1 Today's plan: the day's orders forecast (a range, from the shop's earlier days), what to
 * make ready and how much, the busiest hours, and how often the range held. Clinics open AI10
 * and salons AI11 instead.
 */
export default function MitraToday() {
  const { shop, ready, now, mitra, scope, days } = useMitraData();
  const today = istDay(now);
  const plan = useMemo(() => {
    if (!scope) return null;
    const forecast = forecastDay(days, today);
    const avg = hourly(days, forecast?.weekday);
    const hours = chartHours(avg);
    const r = rush(avg);
    const checks = backtest(days, 28);
    const same = checks.filter((c) => c.weekday === forecast?.weekday);
    const tested = same.length >= 2 ? same.slice(-4) : checks.slice(-7);
    return {
      forecast,
      compare: dayCompare(days, today),
      items: prepPlan(scope, days, forecast),
      avg,
      hours,
      r,
      tested,
      sameDay: same.length >= 2,
      // the earlier days a forecast can lean on, for "1 of 3 days so far"
      counted: days.filter((d) => d.day < today && daysBetween(d.day, today) <= 28).length,
    };
  }, [scope, days, today]);
  const grow = useGrowPlan(scope, days);

  if (shop?.kind === "clinic") return <Redirect href={routes.business.mitra.clinic} />;
  if (shop?.kind === "salon") return <Redirect href={routes.business.mitra.salon} />;

  // "Ask" beside Set today's stock, "Ask Mitra" when it stands alone
  const ask = (label: string) => (
    <Button size="lg" full tone="ink" icon="mic" onPress={() => router.push(routes.business.mitra.ask)} accessibilityLabel="Ask Mitra" testID="ask">
      {label}
    </Button>
  );
  // Set today's stock only once Mitra has amounts to suggest; before that, Ask Mitra alone
  const dock = plan?.forecast && plan.items.length && mitra.settings.prepAndStock ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <View style={{ flexGrow: 1.3 }}>
        <Button size="lg" full onPress={() => router.push(routes.business.menu)}>
          Set today&apos;s stock
        </Button>
      </View>
      <View style={{ flexGrow: 1 }}>{ask("Ask")}</View>
    </View>
  ) : (
    ask("Ask Mitra")
  );

  if (!ready || !plan) {
    return (
      <Screen pad={[48, 16, 0]} dock={dock}>
        <Skeleton w={160} h={28} r={14} />
        <Skeleton h={128} r={16} style={{ marginTop: 16 }} />
        <Skeleton w={200} h={24} style={{ marginTop: 16 }} />
        <Skeleton h={180} r={14} style={{ marginTop: 12 }} />
      </Screen>
    );
  }

  const { forecast, items, avg, hours, r, tested } = plan;
  const settings = mitra.settings;
  const inside = tested.filter((c) => c.inside).length;
  const top2 = [...hours].sort((a, b) => avg[b] - avg[a]).slice(0, 2);

  return (
    <Screen pad={[48, 16, 0]} dock={dock} onRefresh={refresh}>
      <MitraHead title="Today's plan" backTo={routes.business.more as string} right={<MitraChip />} />
      <Muted size={14} style={{ marginTop: 4 }}>
        {longDate(today)}
      </Muted>

      {grow && grow.stage !== "growing" ? <GrowList plan={grow} style={{ marginTop: 12 }} /> : null}

      {forecast ? (
        <Night style={{ borderRadius: 16, paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
          <Text size={13} muted>
            Forecast for today
          </Text>
          <Text style={{ marginTop: 4 }}>
            <Num size={34} green>
              {rangeWords(forecast)}
            </Num>
            <Text size={15}> orders</Text>
          </Text>
          <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
            {oneLine([forecast.sales.high ? `About ${moneyRange(forecast.sales.low, forecast.sales.high)}.` : "", plan.compare ?? `From your last ${plural(forecast.used, "day")} like today.`])}
          </Text>
        </Night>
      ) : (
        <Panel style={{ marginTop: 16, padding: 16 }} testID="mitra-starting">
          <Text weight={600}>Mitra starts after {MIN_DAYS} days of orders</Text>
          <Muted size={14} lh={1.45} style={{ marginTop: 4 }}>
            Then it shows how many orders to expect each day, what to make ready and your busy hours
          </Muted>
          <View accessibilityRole="progressbar" accessibilityLabel="Days of orders so far" accessibilityValue={{ min: 0, max: MIN_DAYS, now: Math.min(plan.counted, MIN_DAYS) }} style={{ flexDirection: "row", gap: 4, marginTop: 12 }}>
            {Array.from({ length: MIN_DAYS }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < plan.counted ? color.ink : "#C4CBC1" }} />
            ))}
          </View>
          <Muted size={13} style={{ marginTop: 8 }}>
            {`${Math.min(plan.counted, MIN_DAYS)} of ${MIN_DAYS} days so far`}
          </Muted>
        </Panel>
      )}

      {grow?.stage === "growing" ? <GrowList plan={grow} /> : null}

      {!forecast ? null : settings.prepAndStock ? (
        <>
          <Headline size={20} style={{ marginTop: 16 }}>
            {r ? `Make ready by ${hourWord(readyBy(avg, hours))}` : "Make ready"}
          </Headline>
          {items.length ? (
            items.map((p, i) => (
              <View key={p.itemId} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.rule }} testID={`plan-${i}`}>
                {p.item?.food ? <FoodMark food={p.item.food} /> : null}
                <View style={{ flex: 1 }}>
                  <Text size={15} weight={600} lh={1.35}>
                    {p.name}
                  </Text>
                  <Muted size={13} lh={1.4}>
                    {p.reason}
                  </Muted>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Num size={20}>{rangeWords(p)}</Num>
                  <Muted size={12}>{p.unit}</Muted>
                </View>
              </View>
            ))
          ) : (
            <Muted size={14} style={{ marginTop: 4 }}>
              Too few orders with items yet. Mitra suggests amounts after about 8 orders.
            </Muted>
          )}
        </>
      ) : (
        <Muted size={14} style={{ marginTop: 16 }}>
          Prep and stock tips are off in Mitra settings
        </Muted>
      )}

      {r ? (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 16, gap: 8 }}>
            <Title>Busiest hours</Title>
            <Muted size={13} style={{ flexShrink: 1, textAlign: "right" }}>
              {rushWords(r, settings.staffByHour)}
            </Muted>
          </View>
          <View style={{ marginTop: 8 }}>
            <Bars
              height={72}
              bars={hours.map((h) => ({ label: hourNum(h), value: avg[h], tone: top2.includes(h) ? "signal" : "ink" }))}
              accessibilityLabel={`Orders by hour on ${forecast ? WEEKDAYS[forecast.weekday] : "your days"}: ${hours.map((h) => `${hourWord(h)} about ${Math.round(avg[h])}`).join(", ")}`}
            />
          </View>
        </>
      ) : null}

      {forecast || tested.length ? (
        <InfoLine style={{ marginTop: 8 }}>
          {tested.length
            ? `Last ${plan.sameDay ? `${tested.length} ${WEEKDAYS[tested[0].weekday]}s` : plural(tested.length, "day")}, the real total landed inside the range ${inside === 1 ? "once" : `${inside} times`}. `
            : "Mitra checks each forecast against the real total once a few days have passed. "}
          <Act onPress={() => router.push(routes.business.mitra.accuracy)} color={color.ink}>
            How good is this?
          </Act>
        </InfoLine>
      ) : null}

      <Title style={{ marginTop: 20 }}>More from Mitra</Title>
      <View style={{ marginTop: 4 }}>
        <Row title="Your week" sub="Sales and orders against the week before" onPress={() => router.push(routes.business.mitra.week)} />
        <Row title="Insights" sub="The next 7 days, busy hours and tips" onPress={() => router.push(routes.business.mitra.insights)} />
        <Row title="Tests and results" sub="Tips you are trying, measured" onPress={() => router.push(routes.business.mitra.tests)} />
        <Row title="Mitra settings" sub="Morning plan, tips and your data" onPress={() => router.push(routes.business.mitra.settings)} divider={false} />
      </View>
    </Screen>
  );
}

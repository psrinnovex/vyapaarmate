import { useMemo } from "react";
import { View } from "react-native";
import { Redirect, router } from "expo-router";
import { istDay } from "@shared/sync/model";
import { Act, Button, Chip, color, FoodMark, Headline, Muted, Night, Num, Row, Screen, Skeleton, Text } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { backtest, chartHours, dayCompare, forecastDay, hourly, prepPlan, readyBy, rush, rushWords } from "@/screens/mitra/engine";
import { Bars, InfoLine, MitraChip, Title, useMitraData } from "@/screens/mitra/parts";
import { sendAtWords } from "@/screens/mitra/store";
import { GrowList, useGrowPlan } from "@/screens/mitra/grow";
import { hourNum, hourWord, longDate, moneyRange, oneLine, plural, rangeWords, WEEKDAYS } from "@/screens/mitra/words";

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
    };
  }, [scope, days, today]);
  const grow = useGrowPlan(scope, days);

  if (shop?.kind === "clinic") return <Redirect href={routes.business.mitra.clinic} />;
  if (shop?.kind === "salon") return <Redirect href={routes.business.mitra.salon} />;

  const dock = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <View style={{ flexGrow: 1.3 }}>
        <Button size="lg" full onPress={() => router.push(routes.business.menu)}>
          Set today&apos;s stock
        </Button>
      </View>
      <View style={{ flexGrow: 1 }}>
        <Button size="lg" full tone="ink" icon="mic" onPress={() => router.push(routes.business.mitra.ask)} testID="ask">
          Ask
        </Button>
      </View>
    </View>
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
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <MitraChip />
        <Chip>Growth and Pro</Chip>
      </View>
      <Muted size={13} style={{ marginTop: 4 }}>
        {longDate(today)}, {sendAtWords(settings.sendAt)}
      </Muted>

      {grow && grow.stage !== "growing" ? <GrowList plan={grow} style={{ marginTop: 12 }} /> : null}

      <Night style={{ borderRadius: 16, paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
        <Text size={13} muted>
          Forecast for today
        </Text>
        {forecast ? (
          <>
            <Text style={{ marginTop: 4 }}>
              <Num size={34} green>
                {rangeWords(forecast)}
              </Num>
              <Text size={15}> orders</Text>
            </Text>
            <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
              {oneLine([forecast.sales.high ? `About ${moneyRange(forecast.sales.low, forecast.sales.high)}.` : "", plan.compare ?? `From your last ${plural(forecast.used, "day")} like today.`])}
            </Text>
          </>
        ) : (
          <>
            <Text size={20} weight={600} style={{ marginTop: 4 }}>
              Not enough days yet
            </Text>
            <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
              Mitra gives a range after 3 earlier days of orders. So far it has {plural(days.length, "day")}.
            </Text>
          </>
        )}
      </Night>

      {grow?.stage === "growing" ? <GrowList plan={grow} /> : null}

      {settings.prepAndStock ? (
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
              {forecast ? "Too few orders with items yet. Mitra suggests amounts after about 8 orders." : "Amounts come with the first forecast"}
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

      <InfoLine style={{ marginTop: 8 }}>
        {tested.length
          ? `Last ${plan.sameDay ? `${tested.length} ${WEEKDAYS[tested[0].weekday]}s` : plural(tested.length, "day")}, the real total landed inside the range ${inside === 1 ? "once" : `${inside} times`}. `
          : "Mitra checks each forecast against the real total once a few days have passed. "}
        <Act onPress={() => router.push(routes.business.mitra.accuracy)} color={color.ink}>
          How good is this?
        </Act>
      </InfoLine>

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

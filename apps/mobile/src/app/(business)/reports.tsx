import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { inr } from "@shared/sync/format";
import { Act, Button, color, CountUp, Headline, haptic, Muted, motion, Num, Screen, Seg, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { router } from "expo-router";
import { routes } from "@/routes";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { Stat, TitleBar } from "@/screens/business/parts";
import { csvText, hourLabel, reportSeries, shopRows, topItems, type Period } from "@/screens/business/ops";
import { shareFile } from "@/screens/business/share-file";

const WORD = ["today", "this week", "this month"];
const PREV = ["yesterday", "last week", "last month"];

/**
 * B36 Reports (phone layout): sales, orders, average order and repeat customers for today, the
 * week or the month, from today's orders and the shop's day history; sales by day, busy hours,
 * top items and how people paid. Export shares a CSV.
 */
export default function Reports() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(60_000);
  const [period, setPeriod] = useState<Period>(1);
  const shop = shopId ? world.shops[shopId] : undefined;
  const data = useMemo(() => reportSeries(world, shopId ?? "", period, now), [world, shopId, period, now]);

  const sales = data.pts.reduce((s, p) => s + p.sales, 0);
  const orders = data.pts.reduce((s, p) => s + p.orders, 0);
  const avg = orders ? Math.round(sales / orders) : 0;
  const delta = data.prev ? sales - data.prev.sales : 0;
  const { customers, payments } = shopRows(world, shopId ?? "");
  const repeat = customers.length ? Math.round((customers.filter((c) => c.orders > 1).length / customers.length) * 100) : 0;
  const max = Math.max(1, ...data.pts.map((p) => p.sales));
  const best = data.pts.reduce((b, p, i) => (p.sales > (data.pts[b]?.sales ?? -1) ? i : b), 0);
  const dense = data.pts.length > 7;
  const top = topItems(data.today, orders, period);
  const paid = payments.filter((p) => p.status === "COMPLETED");
  const upiPct = paid.length ? Math.round((paid.filter((p) => p.method === "UPI").length / paid.length) * 100) : 0;
  const parts = [
    { name: "UPI", pct: upiPct, color: color.ink },
    { name: "Cash", pct: paid.length ? 100 - upiPct : 0, color: color.signal },
  ].filter((p) => p.pct > 0);
  const hours = data.hours.slice(6, 22);
  const hMax = Math.max(1, ...hours);

  const exportCsv = async () => {
    const rows = [[period === 0 ? "Hour" : "Day", "Orders", "Sales (₹)"], ...data.pts.map((p) => [period === 0 ? hourLabel(Number(p.key)) : p.key, p.orders, p.sales / 100])];
    try {
      await shareFile(`report-${["day", "week", "month"][period]}.csv`, csvText(rows), "text/csv", "Report");
      toast("Report exported as CSV", { tone: "ok" });
    } catch {
      haptic.error();
      toast("Couldn't share the report. Try again.", { tone: "bad" });
    }
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <TitleBar title="Reports" />
        </View>
        <Button size="sm" tone="out" icon="download" onPress={() => void exportCsv()}>
          Export
        </Button>
      </View>
      <Seg items={["Day", "Week", "Month"]} index={period} onChange={(i) => setPeriod(i as Period)} label="Period" style={{ marginTop: 8 }} />
      {!ready || !shop ? (
        <>
          <Skeleton h={140} r={14} style={{ marginTop: 16 }} />
          <Skeleton h={200} r={14} style={{ marginTop: 16 }} />
        </>
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            <Stat
              label={`Sales ${WORD[period]}`}
              sub={data.prev ? `${delta >= 0 ? "up" : "down"} ${inr(Math.abs(delta))} on ${PREV[period]}${period === 0 ? " (so far)" : ""}` : undefined}
              style={{ flexBasis: "47%", flexGrow: 1 }}
            >
              <CountUp key={`s${period}`} to={sales} format={(n) => inr(Math.round(n / 100) * 100)} size={26} lh={1.1} />
            </Stat>
            <Stat label="Orders" style={{ flexBasis: "47%", flexGrow: 1 }}>
              <CountUp key={`o${period}`} to={orders} size={26} lh={1.1} />
            </Stat>
            <Stat label="Average order" style={{ flexBasis: "47%", flexGrow: 1 }}>
              <CountUp key={`a${period}`} to={avg} format={(n) => `₹${(n / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} size={26} lh={1.1} />
            </Stat>
            <Stat label="Repeat customers" style={{ flexBasis: "47%", flexGrow: 1 }}>
              <CountUp to={repeat} format={(n) => `${Math.round(n)}%`} size={26} lh={1.1} />
            </Stat>
          </View>

          <Headline size={22} style={{ marginTop: 20 }}>
            Sales by {period === 0 ? "hour" : "day"}
          </Headline>
          {data.pts.length ? (
            <>
              <View
                key={period}
                accessible
                accessibilityRole="image"
                accessibilityLabel={`Sales by ${period === 0 ? "hour" : "day"}, ${WORD[period]}. ${data.pts.map((p) => `${p.label}: ${inr(p.sales)}`).join(", ")}`}
                style={{ flexDirection: "row", alignItems: "flex-end", gap: dense ? 4 : 8, height: 192, marginTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: color.rule }}
              >
                {data.pts.map((p, i) => (
                  <View key={p.key} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 4, justifyContent: "flex-end", height: "100%" }}>
                    {!dense && (
                      <Num size={11} numberOfLines={1}>
                        {inr(p.sales).replace(/\.\d+$/, "")}
                      </Num>
                    )}
                    <Bar height={Math.max(2, Math.round((p.sales / max) * 140))} color={i === best && p.sales > 0 ? color.signal : color.ink} index={i} />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: dense ? 4 : 8, marginTop: 8 }} importantForAccessibility="no-hide-descendants">
                {data.pts.map((p, i) => (
                  <Muted key={p.key} size={12} center numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                    {dense ? (i % (period === 0 ? 2 : 5) === 0 ? p.label : "") : p.label}
                  </Muted>
                ))}
              </View>
            </>
          ) : (
            <Muted style={{ marginTop: 8 }}>No earlier days yet. Your week fills in as you take orders.</Muted>
          )}

          <Headline size={22} style={{ marginTop: 24 }}>
            Busy hours
          </Headline>
          <View style={{ flexDirection: "row", gap: 4, marginTop: 12 }} accessible accessibilityLabel={`Busy hours: ${hours.map((n, k) => `${hourLabel(k + 6)} ${n} orders`).join(", ")}`}>
            {hours.map((n, k) => (
              <View key={k} style={{ flex: 1, height: 32, borderRadius: 4, backgroundColor: `rgba(6,112,42,${(0.1 + (n / hMax) * 0.85).toFixed(2)})` }} />
            ))}
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
            <Muted size={12}>6 am</Muted>
            <Muted size={12}>2 pm</Muted>
            <Muted size={12}>10 pm</Muted>
          </View>

          <Headline size={22} style={{ marginTop: 24 }}>
            Top items
          </Headline>
          <View style={{ marginTop: 4 }}>
            {top.map((t, i) => (
              <View key={t.name} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i < top.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
                <View style={{ flex: 1 }}>
                  <Text lh={1.35}>{t.name}</Text>
                  <Muted size={14}>
                    {period === 0 ? "" : "about "}
                    {t.qty} sold
                  </Muted>
                </View>
                <Num size={16}>{inr(t.amount)}</Num>
              </View>
            ))}
            {!top.length && <Muted style={{ paddingVertical: 12 }}>No orders yet today. Top items come from today&apos;s orders.</Muted>}
          </View>

          <Headline size={22} style={{ marginTop: 20 }}>
            How people paid
          </Headline>
          {parts.length ? (
            <>
              <View
                style={{ flexDirection: "row", gap: 2, height: 12, borderRadius: 6, overflow: "hidden", marginTop: 12 }}
                accessible
                accessibilityLabel={parts.map((p) => `${p.name} ${p.pct}%`).join(", ")}
              >
                {parts.map((p) => (
                  <View key={p.name} style={{ width: `${p.pct}%`, backgroundColor: p.color }} />
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 16, marginTop: 8 }}>
                {parts.map((p) => (
                  <View key={p.name} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                    <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: p.color }} />
                    <Text size={14}>
                      {p.name} {p.pct}%
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Muted style={{ marginTop: 8 }}>No payments yet.</Muted>
          )}
          <Muted size={13} style={{ marginTop: 8 }}>
            Payments confirmed so far. Week and month totals come from your day history.
          </Muted>
          <Text size={14} style={{ marginTop: 16, marginBottom: 8 }}>
            <Act weight={600} onPress={() => router.push(routes.business.tips)}>
              Tips from your orders
            </Act>
          </Text>
        </>
      )}
    </Screen>
  );
}

/** One bar: rises once from the baseline (Reduce Motion: drawn at once). */
function Bar({ height, color: fill, index }: { height: number; color: string; index: number }) {
  const reduce = useReduceMotion();
  const h = useSharedValue(reduce ? height : 0);
  useEffect(() => {
    h.value = reduce ? height : withDelay(index * 30, withTiming(height, { duration: motion.t3 }));
  }, [height, index, reduce, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: fill }, style]} />;
}

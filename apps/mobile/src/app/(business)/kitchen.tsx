import { useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { time } from "@shared/sync/format";
import type { Order } from "@shared/sync/model";
import { Arrive, Button, color, Headline, haptic, IconButton, LiveDot, Num, Raised, Screen, Skeleton, Text, toast } from "@/ui";
import { useClient, useClock, useSyncEvents } from "@/sync";
import { routes } from "@/routes";
import { typeWord } from "@/screens/business/live";
import { useFresh } from "@/screens/business/fresh";
import { useQuietAlerts } from "@/screens/business/live-alerts";
import { stepAt } from "@/screens/business/orders";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { chime } from "@/screens/business/sound";

/** Ticket age: green under 5 minutes, amber to 10, red after. */
const ageColour = (minutes: number) => (minutes >= 10 ? color.alert : minutes >= 5 ? color.pending : color.leaf);

/**
 * B53 Kitchen screen (a wall tablet): accepted orders as tickets, oldest first, coloured by age;
 * one tap marks one ready (the counter and the customer see it). A chime when the counter accepts
 * an order; what to make now and the stock on the bar below.
 */
export default function Kitchen() {
  const { world, ready, status, shop, shopId, fits } = useShop("food");
  const client = useClient();
  const now = useClock(5_000);
  const { width } = useWindowDimensions();
  useQuietAlerts();
  useSyncEvents(
    (event) => {
      if (event.shopId === shopId && event.kind === "order.accepted") chime("order");
    },
    [shopId]
  );

  const { tickets, next, make, stock } = useMemo(() => {
    const orders = Object.values(world.orders).filter((o) => o.shopId === shopId);
    const tickets = orders.filter((o) => o.status === "ACCEPTED" || o.status === "PREPARING").sort((a, b) => (stepAt(a, "ACCEPTED") ?? a.createdAt) - (stepAt(b, "ACCEPTED") ?? b.createdAt));
    const next = orders.filter((o) => o.status === "NEW").sort((a, b) => a.token - b.token);
    const drinks = new Set(Object.values(world.categories).filter((c) => c.shopId === shopId && /drink/i.test(c.name)).map((c) => c.id));
    const totals = new Map<string, number>();
    let drinkCount = 0;
    for (const t of tickets)
      for (const l of t.lines) {
        if (drinks.has(world.items[l.itemId]?.categoryId ?? "")) drinkCount += l.qty;
        else totals.set(l.name, (totals.get(l.name) ?? 0) + l.qty);
      }
    const make = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name, qty]) => ({ name, qty }));
    if (drinkCount) make.push({ name: drinkCount === 1 ? "drink" : "drinks", qty: drinkCount });
    const stock = Object.values(world.items).find((i) => i.shopId === shopId && i.stock !== null);
    return { tickets, next, make, stock };
  }, [world, shopId]);
  const fresh = useFresh(ready, tickets.map((t) => t.id));
  if (!fits) return <NotForThisShop title="The kitchen screen is for food shops" text="Salons and clinics follow their day on Bookings or Reception" />;

  const markReady = (o: Order) => {
    if (!client.mutate("order.status", { orderId: o.id, status: "READY" }).ok) return;
    haptic.success();
    toast(`#${o.token} ready. The counter and the customer can see it.`, { tone: "ok" });
  };
  const columns = Math.max(1, Math.min(4, Math.floor((width - 48) / 272)));
  const cardWidth = `${100 / columns - (columns > 1 ? 2 : 0)}%` as const;

  return (
    <Screen night pad={[24, 24, 24]} contentStyle={{ maxWidth: 10000 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <IconButton name="back" label="Back" color={color.nightMuted} onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.business.counter))} style={{ marginLeft: -12 }} />
        <Headline size={28} color={color.paper} style={{ flex: 1 }}>
          Kitchen, {shop?.name ?? ""}
        </Headline>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LiveDot state={status === "live" ? "live" : status === "offline" ? "offline" : "syncing"} />
          <Text size={15} weight={600} color={color.paper}>
            {status === "live" ? "Live" : status === "offline" ? "Offline, saved" : "Connecting"}
          </Text>
        </View>
        <Num size={28} color={color.paper} accessibilityLabel={`Time now, ${time(now)}`}>
          {time(now)}
        </Num>
      </View>
      {!ready ? (
        <Skeleton h={240} r={16} style={{ marginTop: 16, opacity: 0.2 }} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 16 }}>
          {tickets.map((o) => {
            const m = Math.max(0, Math.floor((now - (stepAt(o, "ACCEPTED") ?? o.createdAt)) / 60_000));
            const tint = ageColour(m);
            const card = (
              <View accessible={false} style={{ backgroundColor: color.paper, borderRadius: 16, padding: 16, borderTopWidth: 12, borderTopColor: tint }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }} accessible accessibilityLabel={`Order ${o.token}, ${m} minutes`}>
                  <Num size={44} lh={1} color={color.ink}>
                    #{o.token}
                  </Num>
                  <Num size={22} color={tint}>
                    {m} min
                  </Num>
                </View>
                <Text weight={600} color={color.ink} style={{ marginTop: 4 }}>
                  {typeWord(o.type)}, {o.customer.split(" ")[0]}
                </Text>
                <View style={{ marginTop: 12 }}>
                  {o.lines.map((l) => (
                    <Text key={l.itemId} size={22} lh={1.4} color={color.ink}>
                      <Num size={22} color={color.ink}>
                        {l.qty}
                      </Num>{" "}
                      {l.name}
                    </Text>
                  ))}
                </View>
                {o.note ? (
                  <View style={{ backgroundColor: color.pendingBg, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginTop: 12 }}>
                    <Text weight={600} color={color.pending}>
                      {o.note}
                    </Text>
                  </View>
                ) : null}
                <Button size="lg" full haptic="none" onPress={() => markReady(o)} accessibilityLabel={`Mark #${o.token} ready`} style={{ marginTop: 16 }}>
                  Ready
                </Button>
              </View>
            );
            return (
              <View key={o.id} style={{ width: cardWidth }}>
                {fresh(o.id) ? <Arrive>{card}</Arrive> : card}
              </View>
            );
          })}
          <View style={{ width: cardWidth, borderWidth: 2, borderStyle: "dashed", borderColor: color.smoke, borderRadius: 16, padding: 16 }}>
            <Text weight={600} color={color.paper}>
              Next in
            </Text>
            <Text size={18} muted style={{ marginTop: 8 }}>
              {next.length
                ? `${next
                    .slice(0, 3)
                    .map((o) => `#${o.token}`)
                    .join(next.length === 2 ? " and " : ", ")}${next.length > 3 ? ` and ${next.length - 3} more` : ""} appear${next.length === 1 ? "s" : ""} here as soon as the counter accepts ${next.length === 1 ? "it" : "them"}`
                : "New orders appear here as soon as the counter accepts them"}
            </Text>
          </View>
        </View>
      )}
      <Raised style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
        <Text size={18} muted>
          To make now
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24, rowGap: 4, alignItems: "baseline" }}>
          {make.length ? (
            make.map((m) => (
              <Text key={m.name} size={18} color={color.paper}>
                <Num size={22} color={color.paper}>
                  {m.qty}
                </Num>{" "}
                {m.name}
              </Text>
            ))
          ) : (
            <Text size={18} color={color.paper}>
              Nothing, all caught up
            </Text>
          )}
        </View>
        {stock && (
          <Text size={18} muted>
            {stock.name}: {stock.available ? `${stock.stock} left in stock` : "sold out"}
          </Text>
        )}
      </Raised>
    </Screen>
  );
}

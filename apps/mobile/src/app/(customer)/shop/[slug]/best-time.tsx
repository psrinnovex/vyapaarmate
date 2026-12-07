import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isService } from "@shared/sync/model";
import { Button, Clay, color, Headline, Panel, Screen, Skeleton, Text } from "@/ui";
import { useClock } from "@/sync";
import { routes } from "@/routes";
import { bestTime, clock } from "@/screens/customer/data";
import { goBack, TitleBar } from "@/screens/customer/kit";
import { useShop } from "@/screens/customer/hooks";

/** C32 Best time to come: the expected wait by hour from the shop's past days; green is quietest. */
export default function BestTime() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { world, shop } = useShop(slug);
  const now = useClock(60_000);
  if (!shop)
    return (
      <Screen>
        <Skeleton h={300} style={{ marginTop: 20 }} />
      </Screen>
    );
  const clinic = shop.kind === "clinic";
  const b = bestTime(world, shop, now);
  const home = clinic ? routes.customer.queue(slug) : routes.customer.shop(slug);
  if (!b.best || !b.worst)
    return (
      <Screen back>
        <Text style={{ marginTop: 20 }}>No opening hours to show</Text>
      </Screen>
    );
  const best = b.best;
  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={() => router.replace(clinic ? routes.customer.queue(slug) : isService(shop.kind) ? routes.customer.book(slug) : routes.customer.shop(slug))}>
            {clinic ? `Join the queue for ${clock(best.h * 60, false)}` : isService(shop.kind) ? `Book around ${clock(best.h * 60)}` : `Order for ${clock(best.h * 60)}`}
          </Button>
          <Button tone="ghost" size="sm" full onPress={() => goBack(home)}>
            Not today
          </Button>
        </>
      }
    >
      <TitleBar title={shop.name} back={home} />
      <Clay name="alarm_clock" size={72} style={{ marginTop: 8 }} />
      <Headline size={28} style={{ marginTop: 12 }}>
        Quietest time {b.today ? "today" : "tomorrow"}: {clock(best.h * 60)} to {clock(best.h * 60 + 60)}
      </Headline>
      <Text style={{ marginTop: 8 }}>
        About a {best.wait}-minute wait then, against {b.worst.wait} minutes at {clock(b.worst.h * 60)} on most days
      </Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Expected wait by hour. Quietest at ${clock(best.h * 60)}, busiest at ${clock(b.worst.h * 60)}.`}
        style={{ flexDirection: "row", gap: 4, alignItems: "flex-end", height: 112, marginTop: 16 }}
      >
        {b.waits.map((w) => (
          <View key={w.h} style={{ flex: 1, alignItems: "center", gap: 4, minWidth: 0 }}>
            <View
              style={{
                width: "100%",
                height: Math.max(8, Math.round(((w.wait / b.max) * 80) / 4) * 4),
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
                backgroundColor: w.h === best.h ? color.signal : color.ink,
                opacity: w.h < b.nowHour && b.today ? 0.35 : 1,
              }}
            />
            <Text size={11} muted numberOfLines={1}>
              {clock(w.h * 60, false).replace(":00", "")}
            </Text>
          </View>
        ))}
      </View>
      <Text size={12} muted style={{ marginTop: 4 }}>
        Expected wait by time of arrival. Green is quietest; faded hours have passed.
      </Text>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          This is an estimate from the {clinic ? "clinic" : "shop"}&apos;s past {b.days} days, updated as {clinic ? "tokens are called" : "orders come in"}. It never uses anyone&apos;s health details.
        </Text>
      </Panel>
    </Screen>
  );
}

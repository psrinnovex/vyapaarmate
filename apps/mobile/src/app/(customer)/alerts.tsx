import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Chip, Clay, color, Headline, Screen, Skeleton, Text } from "@/ui";
import { refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { alertsFor, splitAlerts, type Alert } from "@/screens/customer/alerts";
import { useMyOrders } from "@/screens/customer/hooks";
import { Empty, TitleBar } from "@/screens/customer/kit";

/** CA09 Notifications: from this customer's own orders, bookings, queue place and the offers they said yes to. */
export default function Notifications() {
  const { ready, world, orders } = useMyOrders();
  const now = useClock(30_000);
  const groups = useMemo(() => splitAlerts(alertsFor(world, orders, now), now), [world, orders, now]);

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Notifications" back={routes.customer.home} />
      {!ready ? (
        <View style={{ gap: 12, marginTop: 16 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h={56} />
          ))}
        </View>
      ) : !groups.today.length && !groups.earlier.length ? (
        <Empty title="Nothing yet" text="When a shop accepts your order, it's ready, or your payment is confirmed, it shows here" clay="bell" action="Find a shop" href={routes.customer.search()} />
      ) : (
        <>
          <Section title="Today" alerts={groups.today} first />
          <Section title="Earlier" alerts={groups.earlier} />
        </>
      )}
    </Screen>
  );
}

function Section({ title, alerts, first }: { title: string; alerts: Alert[]; first?: boolean }) {
  if (!alerts.length) return null;
  return (
    <>
      <Headline size={18} style={{ marginTop: first ? 12 : 24 }}>
        {title}
      </Headline>
      <View style={{ marginTop: 4 }}>
        {alerts.map((a, i) => (
          <Pressable
            key={a.id}
            disabled={!a.key}
            accessibilityRole={a.key ? "link" : "text"}
            accessibilityLabel={`${a.title}. ${a.sub}`}
            onPress={() => a.key && router.push(a.service ? routes.customer.booking(a.key) : routes.customer.track(a.key))}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              paddingVertical: 12,
              borderBottomWidth: i === alerts.length - 1 ? 0 : 1,
              borderBottomColor: color.rule,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Clay name={a.clay} size={36} />
            <View style={{ flex: 1 }}>
              <Text weight={a.fresh ? 700 : 400}>{a.title}</Text>
              <Text size={14} muted>
                {a.sub}
              </Text>
            </View>
            {a.offer ? <Chip>Offer</Chip> : null}
          </Pressable>
        ))}
      </View>
    </>
  );
}

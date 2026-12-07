import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { date, inr, phone } from "@shared/sync/format";
import type { Customer } from "@shared/sync/model";
import { arrive, Button, Chip, color, CountUp, Field, haptic, Icon, Muted, Num, Screen, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Stat, TitleBar } from "@/screens/business/parts";
import { consentWords, csvText, customerStats, lastVisit, matchCustomer, shopRows } from "@/screens/business/ops";
import { shareFile } from "@/screens/business/share-file";

/**
 * B30 Customers (phone layout): everyone who ordered, with how often, how much, when last, and
 * what they agreed to on WhatsApp. Search by name or phone; tap one for their page (B31).
 */
export default function Customers() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(60_000);
  const reduce = useReduceMotion();
  const [query, setQuery] = useState("");
  const shop = shopId ? world.shops[shopId] : undefined;

  const customers = useMemo(() => (shopId ? shopRows(world, shopId).customers.sort((a, b) => b.lastAt - a.lastAt) : []), [world, shopId]);
  const shown = customers.filter((c) => matchCustomer(c, query));
  const stats = customerStats(customers, now);

  const exportList = async () => {
    const rows = [
      ["Name", "Phone", "Orders", "Spent (₹)", "Last visit", "Order updates", "Offers"],
      ...customers.map((c) => [c.name, phone(c.phone), c.orders, (c.spent / 100).toFixed(2), date(c.lastAt), c.updates ? "Yes" : "No", c.offers ? "Yes" : "No"]),
    ];
    try {
      await shareFile("customers.csv", csvText(rows), "text/csv", "Customers");
      toast(`Shared ${customers.length} customers. Keep this file private.`, { tone: "ok" });
    } catch {
      haptic.error();
      toast("Couldn't share the list. Try again.", { tone: "bad" });
    }
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Customers" />
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 }}>
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder="Name or phone"
          accessibilityLabel="Name or phone"
          pre={<Icon name="search" size={18} color={color.smoke} />}
          returnKeyType="search"
          autoCorrect={false}
          autoComplete="off"
          boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
          style={{ flex: 1 }}
        />
        <Button size="sm" tone="ink" disabled={!ready || !customers.length} onPress={() => void exportList()}>
          Export list
        </Button>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {(
          [
            ["All customers", stats.all],
            ["Regulars (4+ orders in 30 days)", stats.regular],
            ["Not seen in 6 weeks", stats.gone],
            ["Agreed to offers", stats.offers],
          ] as const
        ).map(([label, n]) => (
          <Stat key={label} label={label} style={{ flexBasis: "47%", flexGrow: 1 }}>
            {ready ? <CountUp to={n} size={28} lh={1.1} /> : <Skeleton w={48} h={28} />}
          </Stat>
        ))}
      </View>

      {!ready || !shop ? (
        <>
          <Skeleton h={56} style={{ marginTop: 16 }} />
          <Skeleton h={56} style={{ marginTop: 8 }} />
          <Skeleton h={56} style={{ marginTop: 8 }} />
        </>
      ) : (
        <LayoutAnimationConfig skipEntering>
          <View style={{ marginTop: 8 }}>
            {shown.map((c, i) => (
              <Animated.View key={c.id} entering={reduce ? undefined : arrive.fade} layout={reduce ? undefined : arrive.layout}>
                <CustomerRow customer={c} now={now} last={i === shown.length - 1} />
              </Animated.View>
            ))}
            {!customers.length && <Muted style={{ marginTop: 8 }}>No customers yet. Everyone who orders from your shop link shows here.</Muted>}
            {customers.length > 0 && !shown.length && <Muted style={{ marginTop: 8 }}>No customer matches “{query.trim()}”</Muted>}
          </View>
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

function CustomerRow({ customer: c, now, last }: { customer: Customer; now: number; last: boolean }) {
  return (
    <Pressable
      onPress={() => router.push(routes.business.customer(c.id))}
      accessibilityRole="link"
      accessibilityLabel={`${c.name}, ${c.orders} orders, ${inr(c.spent)}, last visit ${lastVisit(c.lastAt, now)}, WhatsApp ${consentWords(c)}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.rule,
        backgroundColor: pressed ? color.counter : "transparent",
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight={700} numberOfLines={1}>
          {c.name}
        </Text>
        <Muted size={13}>
          {phone(c.phone)}, {lastVisit(c.lastAt, now)}
        </Muted>
        <View style={{ flexDirection: "row", marginTop: 4 }}>
          <Chip tone={c.offers ? "ok" : "plain"} height={24} size={12}>
            {consentWords(c)}
          </Chip>
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Num size={17}>{inr(c.spent)}</Num>
        <Muted size={13}>
          {c.orders} {c.orders === 1 ? "order" : "orders"}
        </Muted>
      </View>
    </Pressable>
  );
}

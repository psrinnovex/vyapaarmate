import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import type { Order } from "@shared/sync/model";
import { Arrive, Button, Card, Chip, ChipFilter, color, Field, Flash, FlashOnChange, Headline, Icon, Muted, Num, Screen, Seg, Skeleton, Text } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { counterStep, itemsText, ordinal, payChip, statusChip, typeWord } from "@/screens/business/live";
import { useFresh } from "@/screens/business/fresh";
import { FILTERS, matches, shortStep, todaysOrders } from "@/screens/business/orders";
import { useOrderStep } from "@/screens/business/use-order-step";

/**
 * B16 Orders (the Orders tab): today's orders, live. Status segments (New, Preparing, Ready,
 * Done) and the web board's filters, search by token, name or phone, and the next step on each
 * card. New orders arrive at the top in blue; changes from other devices wash green.
 */
export default function OrdersTab() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(15_000);
  const step = useOrderStep();
  const [filter, setFilter] = useState(0);
  const [q, setQ] = useState("");

  const today = useMemo(() => (shopId ? todaysOrders(world, shopId, now) : []), [world, shopId, now]);
  const rows = today.filter((o) => FILTERS[filter].test(o) && matches(o, q));
  const fresh = useFresh(ready && Boolean(shopId), today.map((o) => o.id));

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <Headline size={32}>Orders</Headline>
        <Seg items={["Today", "Past orders"]} index={0} onChange={(i) => i === 1 && router.push(routes.business.pastOrders)} label="Day" style={{ flexGrow: 1, flexBasis: 232 }} />
      </View>
      <Field
        value={q}
        onChangeText={setQ}
        placeholder="Token, name or phone"
        accessibilityLabel="Search orders by token, name or phone"
        pre={<Icon name="search" size={18} color={color.smoke} />}
        returnKeyType="search"
        autoCorrect={false}
        boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
        style={{ marginTop: 12 }}
      />
      <ChipFilter
        label="Show"
        index={filter}
        onChange={setFilter}
        items={FILTERS.map((f) => ({ label: `${f.label} ${today.filter(f.test).length}`, tone: f.tone }))}
        style={{ marginTop: 12 }}
      />
      {!ready || !shopId ? (
        <View style={{ gap: 8, marginTop: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={104} r={14} />
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 12, gap: 8 }}>
          {rows.map((o) => {
            const card = <OrderCard order={o} visits={world.customers[o.customerId]?.orders ?? 1} onStep={() => step(o, counterStep(o)!.to)} />;
            return fresh(o.id) ? <Arrive key={o.id}>{card}</Arrive> : <View key={o.id}>{card}</View>;
          })}
          {!rows.length && (
            <Muted size={15} style={{ paddingVertical: 16 }}>
              {q ? `No order today matches "${q}"` : "No orders here yet today"}
            </Muted>
          )}
        </View>
      )}
      <Muted size={13} style={{ marginTop: 8 }}>
        Blue cards are new. The list updates live; nothing needs refreshing.
      </Muted>
    </Screen>
  );
}

function OrderCard({ order, visits, onStep }: { order: Order; visits: number; onStep: () => void }) {
  const pc = payChip(order);
  const sc = statusChip(order);
  const st = counterStep(order);
  const isNew = order.status === "NEW";
  return (
    <Card
      onPress={() => router.push(routes.business.order(order.id))}
      accessibilityLabel={`Order ${order.token}, ${order.customer}, ${inr(order.total)}, ${sc.text}`}
      style={[{ padding: 12 }, isNew && { backgroundColor: color.infoBg, borderColor: color.infoBg }]}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
        <Num size={20} style={{ minWidth: 56 }}>
          #{order.token}
        </Num>
        <View style={{ flex: 1 }}>
          <Text weight={600} numberOfLines={1}>
            {order.customer}
          </Text>
          <Muted size={13}>
            {typeWord(order.type)}
            {visits > 1 && order.customer !== "Walk-in" ? `, ${ordinal(visits)} order` : ""}
          </Muted>
        </View>
        <Num size={18}>{inr(order.total)}</Num>
      </View>
      <Text size={14} numberOfLines={2} style={{ marginTop: 4, marginLeft: 64 }}>
        {itemsText(order)}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, rowGap: 8, marginTop: 8, marginLeft: 64 }}>
        <Flash id={order.id} style={{ borderRadius: 999 }}>
          <FlashOnChange value={pc.text} style={{ borderRadius: 999 }}>
            <Chip tone={pc.tone} height={26}>
              {pc.text}
            </Chip>
          </FlashOnChange>
        </Flash>
        <FlashOnChange value={sc.text} style={{ borderRadius: 999 }}>
          <Chip tone={sc.tone} height={26}>
            {sc.text}
          </Chip>
        </FlashOnChange>
        {st && (
          <Button size="sm" tone={st.tone} haptic="none" onPress={onStep} accessibilityLabel={`${st.label}, order ${order.token}`} style={{ marginLeft: "auto" }}>
            {shortStep(order)}
          </Button>
        )}
      </View>
    </Card>
  );
}

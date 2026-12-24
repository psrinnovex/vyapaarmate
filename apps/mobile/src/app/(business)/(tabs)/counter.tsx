import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { openIn, SHOP_OUTSIDE } from "@shared/cities";
import { count, inr } from "@shared/sync/format";
import type { Order, Payment, World } from "@shared/sync/model";
import { Arrive, Button, Chip, color, CountUp, Flash, FlashOnChange, Headline, haptic, Icon, LiveDot, Muted, Night, Num, Panel, Row, Screen, ShopBoard, Skeleton, Slip, Switch, Text, toast } from "@/ui";
import { refresh, SYNC_MODE, useBusinessId, useClient, useClock, usePlatform, useSnapshot, useSyncEvents } from "@/sync";
import { routes } from "@/routes";
import { counterStep, isToday, itemsText, mins, moneyToday, ordinal, payChip, shopOrders, statusChip, typeWord } from "@/screens/business/live";
import { FestivalPlan } from "@/screens/business/festival";
import { HomeIconOffer } from "@/screens/home-icon";

const byOld = (a: Order, b: Order) => a.createdAt - b.createdAt;
const byNew = (a: Order, b: Order) => b.createdAt - a.createdAt;

/**
 * B14 Counter (phone): the shop's live counter. New orders spring in at the top of Waiting with a
 * buzz; Accept order moves them to In progress; a UPI payment waiting for a check shows on the
 * night card until someone taps Received. Every change syncs to the shop's other devices.
 */
export default function Counter() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const { served } = usePlatform();
  const client = useClient();
  const now = useClock(15_000);
  const [seen, setSeen] = useState<string | null>(null);
  const data = useMemo(() => counterData(world, shopId ?? "", now), [world, shopId, now]);
  const shop = shopId ? world.shops[shopId] : undefined;

  // A new order from a customer: a buzz the owner feels with the phone in a pocket.
  useSyncEvents(
    (event, own) => {
      if (!own && event.kind === "order.placed" && event.shopId === shopId) haptic.warning();
    },
    [shopId]
  );

  const move = (order: Order) => {
    const step = counterStep(order);
    if (!step) return;
    const result = client.mutate("order.status", { orderId: order.id, status: step.to });
    if (!result.ok) return; // The engine shows why as a toast.
    haptic.success();
    const words: Record<string, string> = { ACCEPTED: "accepted", READY: "ready", DELIVERED: order.type === "DINE_IN" ? "served" : "handed over" };
    toast(`Order #${order.token} ${words[step.to] ?? step.to.toLowerCase()}`, { tone: "ok" });
  };

  const received = (banner: Banner) => {
    if (banner.kind === "check") {
      const result = client.mutate("payment.record", { orderId: banner.order.id, method: "UPI" });
      if (!result.ok) return;
      haptic.success();
      toast(`${inr(banner.amount)} received for #${banner.token}`, { tone: "ok", action: { label: "View", onPress: () => router.push(routes.business.payment(`p_${result.id}`)) } });
    } else {
      // Already confirmed: Received clears the card and opens the payment, as on the web.
      haptic.tap();
      setSeen(banner.id);
      router.push(routes.business.payment(banner.id));
    }
  };

  if (!ready || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <Skeleton w={150} h={58} r={10} />
        <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
          <Skeleton w="56%" h={62} r={14} />
          <Skeleton w="41%" h={62} r={14} />
        </View>
        <Skeleton h={150} r={14} style={{ marginTop: 22 }} />
        <Skeleton h={130} r={14} style={{ marginTop: 8 }} />
      </Screen>
    );
  }

  const banner = data.banner && data.banner.id !== seen ? data.banner : null;
  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <ShopBoard shop={shop} size={15} />
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", flexShrink: 0 }}>
          <Text size={14} weight={600}>
            {shop.open ? "Open" : "Paused"}
          </Text>
          <Switch
            on={shop.open}
            label="Taking orders"
            onChange={(open) => {
              if (client.mutate("shop.open", { shopId: shop.id, open }).ok) toast(open ? "Taking orders again" : "New orders paused", { tone: "ok" });
            }}
          />
        </View>
      </View>

      {shop.suspended && (
        <View accessibilityRole="alert" style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 4, borderRadius: 14, backgroundColor: color.alertBg }}>
          <Text size={14} weight={600} lh={1.5}>
            VyapaarMate paused your shop: {shop.suspended.reason}
          </Text>
          <Muted size={13} lh={1.5}>
            Customers can&apos;t order until the team reopens it, write to support to ask
          </Muted>
        </View>
      )}

      {!shop.geo && (
        <Panel onPress={() => router.push(routes.business.settings.profile)} accessibilityLabel="Customers nearby can't find your shop. Set its pin" style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#FFF1D6" }}>
          <Icon name="pin" size={18} />
          <Text size={14} lh={1.5} style={{ flex: 1 }}>
            Customers nearby can&apos;t find your shop until you set its pin
          </Text>
          <Text size={14} weight={600}>
            Set pin
          </Text>
        </Panel>
      )}

      {SYNC_MODE === "remote" && shop.geo && !openIn(served, shop.geo) && (
        <Panel style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 12, flexDirection: "row", gap: 12, backgroundColor: "#FFF1D6" }}>
          <Icon name="pin" size={18} style={{ marginTop: 2 }} />
          <Text size={14} lh={1.5} style={{ flex: 1 }}>
            {SHOP_OUTSIDE}
          </Text>
        </Panel>
      )}

      <FestivalPlan world={world} shop={shop} now={now} />
      <HomeIconOffer />

      <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
        <Panel style={{ flex: 1.4, paddingVertical: 10, paddingHorizontal: 12 }}>
          <Muted size={12} lh={1.5}>
            Money in today
          </Muted>
          <CountUp to={data.money} format={(n) => inr(Math.round(n / 100) * 100)} size={30} lh={1} />
        </Panel>
        <Panel style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12 }}>
          <Muted size={12} lh={1.5}>
            Orders today
          </Muted>
          <FlashOnChange value={data.today} style={{ alignSelf: "flex-start" }}>
            <Num size={30} lh={1}>
              {count(data.today)}
            </Num>
          </FlashOnChange>
        </Panel>
      </View>

      {banner && (
        <Arrive key={banner.id} from="fade" style={{ marginTop: 12 }}>
          <Night style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: "row", gap: 12, alignItems: "center" }}>
            <LiveDot size={12} />
            <View style={{ flex: 1 }}>
              <Text size={14} lh={1.35}>
                <Num size={18}>{inr(banner.amount)}</Num> by UPI from {banner.payer} for #{banner.token}
              </Text>
              <Text size={14} lh={1.35} muted>
                Did it reach your bank?
              </Text>
            </View>
            <Button size="sm" haptic="none" onPress={() => received(banner)} testID="received">
              Received
            </Button>
          </Night>
        </Arrive>
      )}

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
        <Headline size={20}>Waiting</Headline>
        <FlashOnChange value={data.waiting.length} style={{ borderRadius: 999 }}>
          <Chip tone="new">{`${data.waiting.length} new`}</Chip>
        </FlashOnChange>
      </View>
      {data.waiting.map((order) => (
        <Arrive key={order.id} style={{ marginTop: 8 }}>
          <WaitingSlip order={order} visits={world.customers[order.customerId]?.orders ?? 1} now={now} onAccept={() => move(order)} />
        </Arrive>
      ))}
      {!data.waiting.length && (
        <Muted size={14} style={{ marginTop: 8 }}>
          No new orders. They ring here the moment a customer orders.
        </Muted>
      )}

      <Headline size={20} style={{ marginTop: 14 }}>
        In progress
      </Headline>
      <View style={{ marginTop: 4 }}>
        {data.inProgress.map((order, i) => {
          const chip = statusChip(order);
          return (
            <Arrive key={order.id} from="left">
              <Row
                onPress={() => router.push(routes.business.order(order.id))}
                chevron={false}
                divider={i < data.inProgress.length - 1}
                accessibilityLabel={`Order ${order.token}, ${order.customer}, ${chip.text}`}
                left={
                  <Num size={18} style={{ width: 44 }}>
                    #{order.token}
                  </Num>
                }
                title={<Text numberOfLines={1}>{order.customer}</Text>}
                right={
                  <Flash id={order.id} style={{ borderRadius: 999 }}>
                    <Chip tone={chip.tone}>{chip.text}</Chip>
                  </Flash>
                }
              />
            </Arrive>
          );
        })}
        {!data.inProgress.length && (
          <Muted size={14} style={{ paddingVertical: 8 }}>
            Nothing in progress.
          </Muted>
        )}
      </View>
    </Screen>
  );
}

function WaitingSlip({ order, visits, now, onAccept }: { order: Order; visits: number; now: number; onAccept: () => void }) {
  const pay = payChip(order);
  const ago = mins(order.createdAt, now);
  const step = counterStep(order);
  return (
    <Slip onPress={() => router.push(routes.business.order(order.id))} accessibilityLabel={`Order ${order.token} from ${order.customer}, ${inr(order.total)}`} style={{ padding: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Num size={24}>#{order.token}</Num>
        <Muted size={13} weight={600}>
          {typeWord(order.type)}, {ago === "just now" ? ago : `${ago} ago`}
        </Muted>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <Text weight={600}>{order.customer}</Text>
        {visits > 1 && (
          <Chip height={22} size={12}>
            {`${ordinal(visits)} order`}
          </Chip>
        )}
      </View>
      <Muted size={14} numberOfLines={2}>
        {itemsText(order)}
      </Muted>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8, gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, flexShrink: 1 }}>
          <Num size={20}>{inr(order.total)}</Num>
          <Flash id={order.id} style={{ borderRadius: 999 }}>
            <Chip tone={pay.tone} height={24}>
              {pay.text}
            </Chip>
          </Flash>
        </View>
        {step && (
          <Button size="sm" tone={step.tone} haptic="none" onPress={onAccept} testID={`accept-${order.token}`} style={{ alignSelf: "center", flexShrink: 0 }}>
            {step.label}
          </Button>
        )}
      </View>
    </Slip>
  );
}

type Banner =
  | { kind: "check"; id: string; order: Order; amount: number; payer: string; token: number }
  | { kind: "paid"; id: string; payment: Payment; amount: number; payer: string; token: number };

function counterData(world: World, shopId: string, now: number) {
  const orders = shopOrders(world, shopId);
  const waiting = orders.filter((o) => o.status === "NEW").sort(byNew);
  const preparing = orders.filter((o) => o.status === "ACCEPTED" || o.status === "PREPARING").sort(byOld);
  const ready = orders.filter((o) => o.status === "READY").sort(byOld);
  const today = orders.filter((o) => o.status !== "CANCELLED" && isToday(o.createdAt, now)).length;
  // The UPI card: the newest UPI order still waiting for someone to confirm the money, else the
  // newest UPI payment confirmed today (tap Received to clear it).
  const check = orders
    .filter((o) => o.method === "UPI" && o.pay === "PENDING" && o.status !== "CANCELLED" && isToday(o.createdAt, now))
    .sort(byNew)[0];
  const paid = Object.values(world.payments)
    .filter((p) => p.shopId === shopId && p.method === "UPI" && p.status === "COMPLETED" && isToday(p.at, now))
    .sort((a, b) => b.at - a.at)[0];
  const first = (name: string) => name.split(" ")[0] || name;
  const banner: Banner | null = check
    ? { kind: "check", id: `check:${check.id}`, order: check, amount: check.total, payer: first(check.customer), token: check.token }
    : paid
      ? { kind: "paid", id: paid.id, payment: paid, amount: paid.amount, payer: first(paid.payer), token: paid.token }
      : null;
  return { waiting, inProgress: [...preparing, ...ready], today, money: moneyToday(world, shopId, now), banner };
}

import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr, plural, time } from "@shared/sync/format";
import { Button, Clay, color, Flash, Headline, Num, Raised, Screen, Sheet, Text, toast } from "@/ui";
import { refresh, useClient, useClock } from "@/sync";
import { routes } from "@/routes";
import { aheadOf, itemsOf, orderKey, queueOf } from "@/screens/customer/data";
import { cancelByCustomer } from "@/screens/customer/actions";
import { useMyOrders, useOrderToasts, useShop } from "@/screens/customer/hooks";
import { LiveBadge, Loading, TitleBar } from "@/screens/customer/kit";
import { startCart } from "@/screens/customer/store";
import { stepWord } from "@/screens/customer/words";

/**
 * C31 My place in the clinic queue (the night stage): your token and the one being seen, how many
 * are ahead and when to come back, the fee, pay by UPI or leave the queue. Before joining: what
 * the queue looks like now, and "Join the queue".
 */
export default function Queue() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const client = useClient();
  const { ready, world, shop } = useShop(slug);
  const { orders, ready: mineReady } = useMyOrders();
  const now = useClock(15_000);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = shop ? (orders.find((o) => o.shopId === shop.id && !o.slot && o.status !== "DELIVERED" && o.status !== "CANCELLED") ?? null) : null;
  useOrderToasts(mine, shop);

  if (!shop || !ready || !mineReady)
    return (
      <Screen night>
        <Loading night />
      </Screen>
    );

  const q = queueOf(world, shop.id, now);
  const consult = itemsOf(world, shop.id).find((i) => i.available);
  const header = (
    <>
      <TitleBar title={`${shop.name} queue`} size={24} back={routes.customer.book(slug)} right={<LiveBadge />} />
      <Text size={14} muted>
        {shop.kind === "clinic" ? `${shop.owner}, today` : "Today"}
      </Text>
    </>
  );

  if (!mine) {
    const ahead = q.waiting.length + (q.seeing ? 1 : 0);
    return (
      <Screen night onRefresh={refresh}>
        {header}
        <View style={{ flexDirection: "row", gap: 12, marginTop: 24 }}>
          <Raised style={{ flex: 1, padding: 16 }}>
            <Text size={14} muted>
              You would be
            </Text>
            <Flash id={shop.id} style={{ alignSelf: "flex-start" }}>
              <Num size={88} lh={0.9} color={color.signal} style={{ marginTop: 8 }}>
                {q.next}
              </Num>
            </Flash>
          </Raised>
          <Raised style={{ flex: 1, padding: 16 }}>
            <Text size={14} muted>
              Now seeing
            </Text>
            <Num size={88} lh={0.9} style={{ marginTop: 8 }}>
              {q.nowSeeing ?? "–"}
            </Num>
          </Raised>
        </View>
        <View style={{ backgroundColor: color.paper, borderRadius: 14, padding: 16, marginTop: 12 }}>
          <Headline size={26} color={color.ink}>
            {ahead ? `${plural(ahead, "person", "people")} ahead` : "Nobody is waiting"}
          </Headline>
          <Text size={15} color={color.ink} style={{ marginTop: 8 }}>
            {ahead ? `About ${ahead * (consult?.minutes ?? 15)} minutes if you join now. We send a WhatsApp message when you are next.` : "Join now and go straight in"}
          </Text>
        </View>
        {consult && (
          <Raised style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text size={14}>{consult.name}</Text>
              <Num size={17}>{inr(consult.price)}</Num>
            </View>
            <Text size={14} muted lh={1.5} style={{ marginTop: 4 }}>
              Pay at the desk, or now by UPI. Healthcare services carry no GST.
            </Text>
          </Raised>
        )}
        <View style={{ gap: 8, marginTop: 20 }}>
          <Button
            full
            disabled={!consult || !shop.open}
            onPress={() => {
              if (!consult) return;
              startCart(shop.id, [{ itemId: consult.id, qty: 1 }], { type: "SERVICE_AT_LOCATION", queue: true });
              router.push(routes.customer.checkout);
            }}
          >
            {shop.open ? "Join the queue" : "The queue is closed now"}
          </Button>
          <Button tone="out" full onPress={() => router.push(routes.customer.bestTime(slug))}>
            Best time to come
          </Button>
        </View>
      </Screen>
    );
  }

  const ahead = aheadOf(world, mine, now);
  const turn = mine.status === "PREPARING";
  const per = Math.max(
    10,
    mine.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 15), 0),
  );
  const wait = ahead * per;
  const key = orderKey(mine);

  const leave = async () => {
    setBusy(true);
    const r = await cancelByCustomer(client, mine, "left the queue", true, now);
    setBusy(false);
    setLeaving(false);
    if (!r.ok) return;
    toast(`You left the queue. Token ${mine.token} is free.`, { tone: "ok" });
    router.replace(routes.customer.bookings);
  };

  return (
    <Screen night onRefresh={refresh}>
      {header}
      <View style={{ flexDirection: "row", gap: 12, marginTop: 24 }}>
        <Raised style={{ flex: 1, padding: 16 }}>
          <Clay name="ticket" size={48} style={{ position: "absolute", right: 12, top: 12, transform: [{ rotate: "-12deg" }] }} />
          <Text size={14} muted>
            Your token
          </Text>
          <Num size={88} lh={0.9} color={color.signal} style={{ marginTop: 8 }}>
            {mine.token}
          </Num>
        </Raised>
        <Raised style={{ flex: 1, padding: 16 }}>
          <Text size={14} muted>
            Now seeing
          </Text>
          <Flash id={q.seeing?.id ?? "none"} style={{ alignSelf: "flex-start" }}>
            <Num size={88} lh={0.9} style={{ marginTop: 8 }}>
              {q.nowSeeing ?? "–"}
            </Num>
          </Flash>
        </Raised>
      </View>
      <Flash id={mine.id} style={{ marginTop: 12, borderRadius: 14 }}>
        <View style={{ backgroundColor: color.paper, borderRadius: 14, padding: 16 }} accessibilityLiveRegion="polite">
          <Headline size={26} color={color.ink}>
            {turn ? "It's your turn. Go in now." : mine.status === "NEW" ? "Waiting for the clinic to confirm" : ahead === 0 ? "You're next" : `${plural(ahead, "person", "people")} ahead of you`}
          </Headline>
          <Text size={15} color={color.ink} style={{ marginTop: 8 }}>
            {turn ? `${shop.owner} is ready for you` : `About ${wait || 5} minutes. Come back by ${time(now + Math.max(5, wait) * 60_000)}. We will send a WhatsApp message when you are next.`}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }} accessible={false}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < 5 - Math.min(ahead, 5) ? color.leaf : color.rule }} />
            ))}
          </View>
          <Text size={13} color={color.smoke} style={{ marginTop: 8 }}>
            {stepWord(shop.kind, mine.status, mine.type)}
          </Text>
        </View>
      </Flash>
      <Raised style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text size={14}>Consultation fee</Text>
          <Num size={17}>{inr(mine.total)}</Num>
        </View>
        <Text size={14} muted lh={1.5} style={{ marginTop: 4 }}>
          {mine.pay === "COMPLETED" ? "Paid by UPI. Show your token at the desk." : "Pay at the desk, or now by UPI. Healthcare services carry no GST."}
        </Text>
      </Raised>
      <View style={{ gap: 8, marginTop: 20 }}>
        {mine.pay === "PENDING" && (
          <Button full onPress={() => router.push(routes.customer.pay(key))}>
            {`Pay ${inr(mine.total)} now by UPI`}
          </Button>
        )}
        <Button tone="out" full onPress={() => router.push(routes.customer.booking(key))}>
          Booking details
        </Button>
        {(mine.status === "NEW" || mine.status === "ACCEPTED") && (
          <Button tone="out" full onPress={() => setLeaving(true)}>
            Leave the queue
          </Button>
        )}
      </View>
      <Sheet open={leaving} onClose={() => setLeaving(false)} label="Leave the queue?" title="Leave the queue?">
        <Text size={15} muted>
          Token {mine.token} goes to the next person. You can join again later.
        </Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button tone="danger" size="lg" full busy={busy} haptic="warning" onPress={() => void leave()}>
            Leave the queue
          </Button>
          <Button tone="out" size="lg" full onPress={() => setLeaving(false)}>
            Stay in the queue
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

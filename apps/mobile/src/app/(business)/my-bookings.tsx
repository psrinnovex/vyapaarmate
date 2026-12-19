import { View } from "react-native";
import { time } from "@shared/sync/format";
import { Arrive, Button, Card, Chip, FlashOnChange, Headline, Muted, Screen, Skeleton, Slip, Text, type ChipTone } from "@/ui";
import { refresh, SYNC_MODE, useAccount, useClock } from "@/sync";
import { useFresh } from "@/screens/business/fresh";
import { useBookingStep } from "@/screens/business/salon-parts";
import { bookings, istMidnight, serviceMinutes, serviceName, slotOf, staffFor } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { salonStore, useLocal } from "@/screens/business/stores";

/**
 * B54 My bookings (service staff): today's bookings with this stylist only, Start the next one and
 * Done when finished. Prices and payments stay with the front desk.
 */
export default function MyBookings() {
  const { world, ready, shop, shopId, fits } = useShop("service");
  const { account } = useAccount();
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const step = useBookingStep();

  // The stylist signed in on this phone, by first name; the demo falls back to its stylist, Divya.
  const firstName = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const first = firstName(account?.name ?? "");
  const me = salon.people.find((p) => !!first && firstName(p.name) === first) ?? (SYNC_MODE === "demo" ? (salon.people.find((p) => p.id === "divya") ?? salon.people[0]) : undefined);
  const midnight = istMidnight(now);
  const mine = bookings(world, shopId)
    .filter((o) => !!me && slotOf(o) >= midnight && slotOf(o) < midnight + 86_400_000 && staffFor(o, salon) === me.id)
    .sort((a, b) => slotOf(a) - slotOf(b));
  const fresh = useFresh(ready, mine.map((o) => o.id));
  if (!fits) return <NotForThisShop title="My bookings are for salon staff" text="This shop takes orders. Find them on the Orders tab." />;
  const nextId = mine.find((o) => o.status === "ACCEPTED" || o.status === "NEW")?.id;
  if (!me) {
    return (
      <Screen pad={[48, 16, 0]} back onRefresh={refresh}>
        <Headline size={30}>Your bookings</Headline>
        <Muted style={{ marginTop: 8 }} lh={1.5}>
          {`Your bookings show here once the owner adds you to the salon's people with the name ${account?.name ?? "you signed in with"}`}
        </Muted>
      </Screen>
    );
  }

  return (
    <Screen pad={[48, 16, 0]} back onRefresh={refresh}>
      <Muted size={14}>
        {shop?.name ?? "The salon"}, signed in as {me.name}
      </Muted>
      <Headline size={30}>
        Today, {mine.length} {mine.length === 1 ? "booking" : "bookings"}
      </Headline>
      {!ready ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          <Skeleton h={96} r={14} />
          <Skeleton h={96} r={14} />
        </View>
      ) : (
        mine.map((o) => {
          const st: { tone: ChipTone; w: string } = o.status === "DELIVERED" ? { tone: "ok", w: "Done" } : o.status === "PREPARING" ? { tone: "new", w: "In chair" } : o.id === nextId ? { tone: "plain", w: "Next" } : { tone: "plain", w: "Later" };
          const live = o.status === "PREPARING" || o.id === nextId;
          const note = salon.notes[o.id] ?? o.note;
          const Box = live ? Slip : Card;
          const card = (
            <Box style={{ paddingVertical: live ? 12 : 13, paddingHorizontal: live ? 14 : 15, marginTop: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text variant="num" size={22}>
                  {time(slotOf(o))}
                </Text>
                <FlashOnChange value={st.w} style={{ borderRadius: 999 }}>
                  <Chip tone={st.tone}>{st.w}</Chip>
                </FlashOnChange>
              </View>
              <Text weight={600}>{o.customer}</Text>
              <Muted size={14}>
                {serviceName(o)}, {serviceMinutes(world, o)} min{note ? `. Note: ${note}` : ""}
              </Muted>
              {o.status === "PREPARING" && (
                <Button size="sm" full haptic="none" style={{ marginTop: 12 }} onPress={() => step(o, "DELIVERED")}>
                  Done
                </Button>
              )}
              {o.id === nextId && (
                <Button size="sm" tone="out" full haptic="none" style={{ marginTop: 12 }} onPress={() => step(o, "PREPARING")}>
                  Start
                </Button>
              )}
            </Box>
          );
          return fresh(o.id) ? <Arrive key={o.id}>{card}</Arrive> : <View key={o.id}>{card}</View>;
        })
      )}
      {ready && !mine.length && (
        <Card style={{ padding: 16, marginTop: 12 }}>
          <Text>No bookings with you today yet. New ones appear here as customers book.</Text>
        </Card>
      )}
      <Muted size={13} style={{ marginTop: 12 }}>
        You see only your own bookings. Prices and payments stay with the front desk.
      </Muted>
    </Screen>
  );
}

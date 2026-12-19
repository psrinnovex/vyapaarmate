import { useState } from "react";
import { Linking, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { date, inr, phone as phoneText, time } from "@shared/sync/format";
import { Button, Chip, Field, FlashOnChange, Headline, IconButton, Muted, Num, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { useClock } from "@/sync";
import { routes } from "@/routes";
import { findOrder } from "@/screens/business/orders";
import { useBookingStep } from "@/screens/business/salon-parts";
import { bookingState, serviceMinutes, serviceName, slotOf, staffFor } from "@/screens/business/service-rules";
import { NotForThisShop, RedLink, useShop } from "@/screens/business/service-shop";
import { salonStore, useLocal } from "@/screens/business/stores";

const toBookings = () => (router.canGoBack() ? router.back() : router.replace(routes.business.bookings));

/** B21 Booking: when, who, the price, a note for the stylist, and the next step (confirm, start, done). */
export default function Booking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { world, ready, shopId, fits } = useShop("service");
  const salon = useLocal(salonStore);
  const now = useClock(30_000);
  const step = useBookingStep();
  const [note, setNote] = useState<string | null>(null);
  const [cancel, setCancel] = useState(false);
  const order = shopId ? findOrder(world, shopId, String(id ?? "")) : null;

  if (!fits) return <NotForThisShop title="Bookings are for salons and clinics" text="This shop takes orders. Find them on the Orders tab." />;
  if (!ready || !order) {
    return (
      <Screen pad={[48, 16, 0]} back backTo={routes.business.bookings as string}>
        {ready ? (
          <Text style={{ marginTop: 8 }}>This booking is not on this device</Text>
        ) : (
          <>
            <Skeleton w={200} h={44} />
            <Skeleton h={160} style={{ marginTop: 16 }} />
          </>
        )}
      </Screen>
    );
  }

  const st = bookingState(order, now);
  const at = slotOf(order);
  const end = at + serviceMinutes(world, order) * 60_000;
  const person = salon.people.find((p) => p.id === staffFor(order, salon));
  const visits = world.customers[order.customerId]?.orders ?? 1;
  const saved = salon.notes[order.id] ?? order.note;
  const open = order.status === "NEW" || order.status === "ACCEPTED";
  const primary = order.status === "NEW" ? { label: "Confirm booking", to: "ACCEPTED" as const } : order.status === "ACCEPTED" ? { label: "Start service", to: "PREPARING" as const } : order.status === "PREPARING" ? { label: "Mark done", to: "DELIVERED" as const } : null;
  const saveNote = () => {
    if (note === null || note.trim() === saved) return;
    salonStore.set((s) => ({ ...s, notes: { ...s.notes, [order.id]: note.trim() } }));
    toast("Note saved for the stylist", { tone: "ok" });
    setNote(null);
  };
  const rows: [string, React.ReactNode][] = [
    ["Customer", `${order.customer}, ${phoneText(order.phone)}`],
    ["Service", serviceName(order)],
    ["With", person?.name ?? "Anyone free"],
    [
      "Price",
      <Text key="p" size={15}>
        <Num size={17}>{inr(order.total)}</Num>, {order.pay === "COMPLETED" ? `paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}` : order.pay === "REFUNDED" ? "refunded" : "pay at the salon"}
      </Text>,
    ],
    ["Booked", `${order.customer === "Walk-in" ? "At the desk" : "Online"}, ${date(order.createdAt).replace(/ \d{4}$/, "")}`],
  ];

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          {primary ? (
            <Button size="lg" tone="ink" full haptic="none" onPress={() => step(order, primary.to)} testID="booking-step">
              {primary.label}
            </Button>
          ) : (
            <Button size="lg" tone="out" full onPress={toBookings}>
              Back to bookings
            </Button>
          )}
          {open && <RedLink onPress={() => setCancel(true)}>Cancel booking</RedLink>}
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back to bookings" onPress={toBookings} style={{ marginLeft: -10 }} />
        <Headline size={26} style={{ flex: 1 }}>
          Booking
        </Headline>
        <FlashOnChange value={st.word} style={{ borderRadius: 999 }}>
          <Chip tone={st.tone}>{st.word}</Chip>
        </FlashOnChange>
      </View>
      <Num size={44} lh={1} style={{ marginTop: 12 }}>
        {time(at).replace(/ (am|pm)$/, "")} to {time(end)}
      </Num>
      <Headline size={20} style={{ marginTop: 4 }}>
        {new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" }).format(at)}
      </Headline>
      <View style={{ marginTop: 12 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
            <Muted size={15}>{k}</Muted>
            {typeof v === "string" ? (
              <Text size={15} style={{ flexShrink: 1, textAlign: "right" }}>
                {v}
              </Text>
            ) : (
              <FlashOnChange value={order.pay}>{v}</FlashOnChange>
            )}
          </View>
        ))}
      </View>
      <Field
        label="Note for the stylist"
        multiline
        rows={2}
        value={note ?? saved}
        onChangeText={setNote}
        onBlur={saveNote}
        placeholder={`${visits > 1 ? `Visit ${visits}. ` : ""}Anything the stylist should know`}
        returnKeyType="done"
        blurOnSubmit
        onSubmitEditing={saveNote}
        style={{ marginTop: 16 }}
      />
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        <Button size="sm" tone="out" icon="phone" full style={{ flex: 1 }} onPress={() => void Linking.openURL(`tel:+91${order.phone}`)} accessibilityLabel={`Call ${order.customer}`}>
          Call
        </Button>
        <Button size="sm" tone="out" full style={{ flex: 1 }} disabled={!open} onPress={() => toast("Moving a booking comes with the next update. Cancel it and add it again for now.", { tone: "info", ms: 5000 })}>
          Move
        </Button>
        <Button size="sm" tone="out" full style={{ flex: 1 }} disabled={!open} onPress={() => step(order, "CANCELLED", "No-show") && toBookings()}>
          No-show
        </Button>
      </View>
      <Sheet open={cancel} onClose={() => setCancel(false)} label="Cancel booking" title={`Cancel ${order.customer}'s booking?`}>
        <Muted size={14}>
          {serviceName(order)} at {time(at)}. They get a WhatsApp message with the reason.
        </Muted>
        <View style={{ gap: 8, marginTop: 16 }}>
          {["The customer asked", "The stylist is unwell", "We're closing early"].map((r) => (
            <Button
              key={r}
              tone="out"
              full
              haptic="none"
              onPress={() => {
                if (!step(order, "CANCELLED", r)) return;
                setCancel(false);
                toBookings();
              }}
            >
              {r}
            </Button>
          ))}
          <Button tone="ghost" full onPress={() => setCancel(false)}>
            Keep the booking
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

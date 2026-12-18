import { useState } from "react";
import { View } from "react-native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { Act, Button, Chip, Clay, color, Flash, Headline, Icon, Num, Panel, Screen, Sheet, ShopBoard, Text, toast, type ChipTone } from "@/ui";
import { refresh, useClient, useClock } from "@/sync";
import { routes } from "@/routes";
import { bookingMinutes, canCancel, dayMonth, longDate, sentence, statusChip } from "@/screens/customer/data";
import { cancelByCustomer } from "@/screens/customer/actions";
import { useOrder, useOrderToasts } from "@/screens/customer/hooks";
import { ButtonRow, KeyValue, LiveBadge, TitleBar } from "@/screens/customer/kit";
import { OrderGate } from "@/screens/customer/order-parts";
import { bookingIcs, shareFile } from "@/screens/customer/share-file";

/**
 * C13 Booking (salon or clinic): the time, service, pay, address with a map, the change rule,
 * add to calendar and call, then reschedule (C04) or cancel up to two hours before.
 */
export default function Booking() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const client = useClient();
  const { ready, order, shop, refused, missing, world } = useOrder(key);
  const now = useClock(30_000);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useOrderToasts(order, shop);
  if (!order || !shop) return <OrderGate ready={ready} refused={refused} missing={missing} />;

  const where = shop.kind === "clinic" ? "clinic" : "salon";
  const minutes = bookingMinutes(world, order);
  const chip: { tone: ChipTone; text: string } =
    order.status === "NEW" ? { tone: "wait", text: `Waiting for the ${where}` } : order.status === "ACCEPTED" ? { tone: "ok", text: `Confirmed by ${where}` } : statusChip(shop, order);
  const cancellable = canCancel(order, true, now);
  const active = order.status !== "DELIVERED" && order.status !== "CANCELLED";
  const until = order.slot ? order.slot - 2 * 3_600_000 : null;

  const doCancel = async () => {
    setBusy(true);
    const r = await cancelByCustomer(client, order, "booking cancelled", true, now);
    setBusy(false);
    setAsking(false);
    if (r.ok) {
      toast(`Booking #${order.token} cancelled`, { tone: "ok" });
      router.replace(routes.customer.bookings);
    }
  };

  const addToCalendar = () =>
    void shareFile(
      `${shop.slug}-booking-${order.token}.ics`,
      bookingIcs(shop, order, minutes, Date.now()),
      "text/calendar",
      "com.apple.ical.ics",
      `${order.lines.map((l) => l.name).join(", ")} at ${shop.name}, ${order.slot ? `${longDate(order.slot)}, ${time(order.slot)}` : "today's queue"}. ${shop.address}`,
    ).catch(() => toast("That didn't open. Try again.", { tone: "bad" }));

  return (
    <Screen
      onRefresh={refresh}
      dock={
        active ? (
          <>
            {order.slot && cancellable ? (
              <Button tone="ink" size="lg" full onPress={() => router.push(routes.customer.book(shop.slug, key))}>
                Reschedule
              </Button>
            ) : null}
            {cancellable ? (
              <Button tone="ghost" size="sm" full onPress={() => setAsking(true)} accessibilityLabel="Cancel booking">
                <Text weight={600} color={color.alert}>
                  Cancel booking
                </Text>
              </Button>
            ) : (
              <Button tone="out" size="lg" full onPress={() => void Linking.openURL(`tel:+91${shop.phone}`)}>
                Call to change it
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <TitleBar title="Booking" back={routes.customer.bookings} label="Back to your bookings" right={<LiveBadge />} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8, gap: 12 }}>
        <ShopBoard shop={shop} size={14} localSize={15} />
        <Flash id={order.id} style={{ borderRadius: 999, flexShrink: 0 }}>
          <Chip tone={chip.tone}>{chip.text}</Chip>
        </Flash>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 20 }}>
        <View style={{ flex: 1 }}>
          {order.slot ? (
            <>
              <Num size={44} lh={1}>
                {time(order.slot)}
              </Num>
              <Headline size={22} style={{ marginTop: 4 }}>
                {longDate(order.slot)}
              </Headline>
            </>
          ) : (
            <>
              <Num size={44} lh={1}>
                Token {order.token}
              </Num>
              <Headline size={22} style={{ marginTop: 4 }}>
                Today&apos;s queue
              </Headline>
            </>
          )}
        </View>
        <Clay name="spiral_calendar" size={68} />
      </View>
      <View style={{ marginTop: 16 }}>
        <KeyValue k={shop.kind === "clinic" ? "Consultation" : "Service"} v={order.lines.map((l) => l.name).join(", ")} />
        <KeyValue k="Time" v={`${minutes} min`} />
        <KeyValue k={shop.kind === "clinic" ? "Doctor" : "Token"} v={shop.kind === "clinic" ? shop.owner : `#${order.token}`} />
        <KeyValue
          k="Pay"
          v={
            <Text size={15} style={{ textAlign: "right" }}>
              <Num size={17}>{inr(order.total)}</Num> {order.pay === "COMPLETED" ? "paid by UPI" : order.pay === "REFUNDED" ? "refunded" : `at the ${where}`}
            </Text>
          }
        />
      </View>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
        <Icon name="pin" size={18} />
        <Text style={{ flex: 1 }} lh={1.35}>
          {shop.address}
        </Text>
        <Text>
          <Act weight={600} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`)}>
            Map
          </Act>
        </Text>
      </View>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12, ...(order.status === "CANCELLED" ? { backgroundColor: color.alertBg } : null) }}>
        <Text size={14} lh={1.5} color={order.status === "CANCELLED" ? color.alert : undefined}>
          {order.status === "CANCELLED"
            ? order.cancelReason || "This booking was cancelled."
            : until
              ? `Free to change or cancel until ${time(until)} on ${dayMonth(until)}. After that, call the ${where}.`
              : `To leave the queue, use the queue page or call the ${where}`}
        </Text>
      </Panel>
      <ButtonRow style={{ marginTop: 16 }}>
        <Button tone="out" size="sm" icon="calendar" full style={{ flex: 1 }} onPress={addToCalendar}>
          Add to calendar
        </Button>
        <Button tone="out" size="sm" icon="phone" full style={{ flex: 1 }} onPress={() => void Linking.openURL(`tel:+91${shop.phone}`)}>
          {`Call ${where}`}
        </Button>
      </ButtonRow>
      <View style={{ flexDirection: "row", gap: 16, justifyContent: "center", flexWrap: "wrap", marginTop: 16 }}>
        {!order.slot && active && (
          <Text size={15}>
            <Act weight={600} onPress={() => router.push(routes.customer.queue(shop.slug))}>
              My place in the queue
            </Act>
          </Text>
        )}
        <Text size={15}>
          <Act weight={600} onPress={() => router.push(routes.customer.receipt(key))}>
            Receipt
          </Act>
        </Text>
        {order.pay === "PENDING" && order.status !== "CANCELLED" && (
          <Text size={15}>
            <Act weight={600} onPress={() => router.push(routes.customer.pay(key))}>
              Pay now by UPI
            </Act>
          </Text>
        )}
      </View>
      <Sheet open={asking} onClose={() => setAsking(false)} label="Cancel this booking?" title={`Cancel booking #${order.token}?`}>
        <Text size={15} muted>
          {sentence(`${shop.name} frees the time for someone else.${order.pay === "COMPLETED" ? ` Your ${inr(order.total)} goes back to the same UPI account.` : ""}`)}
        </Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button tone="danger" size="lg" full busy={busy} onPress={() => void doCancel()}>
            Cancel booking
          </Button>
          <Button tone="out" size="lg" full onPress={() => setAsking(false)}>
            Keep my booking
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

import { useEffect, useRef, useState } from "react";
import { Linking, Platform, Share, View, type TextInput } from "react-native";
import { router } from "expo-router";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { date, inr, phone as phoneText, time } from "@shared/sync/format";
import type { Order, World } from "@shared/sync/model";
import { waLink } from "@shared/whatsapp";
import { Arrive, Button, Card, Chip, color, ErrorText, Field, FlashOnChange, FoodMark, Headline, haptic, Icon, IconButton, motion, Muted, Num, Panel, Rule, Screen, Sheet, Skeleton, Slip, Text, toast, useReduceMotion } from "@/ui";
import { useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { counterStep, isToday, mins, payChip, statusChip, typeWord } from "./live";
import { billText, cancelReason, findOrder, REASONS, STAGES, stageIndex, stepAt } from "./orders";
import { RedOutline } from "./service-shop";
import { useFresh } from "./fresh";
import { useOrderStep } from "./use-order-step";

const back = (id?: string) => (router.canGoBack() ? router.back() : router.replace(id ? routes.business.order(id) : routes.business.counter));

/**
 * B17 Order: its steps, items, payment (record cash or UPI received), WhatsApp updates, and the
 * dock: the next step, Print (shares the bill), Call, Cancel (B18 opens as a sheet over it).
 */
export function OrderScreen({ id }: { id: string }) {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const client = useClient();
  const now = useClock(15_000);
  const step = useOrderStep();
  const order = shopId ? findOrder(world, shopId, id) : null;

  if (!ready || !shopId) {
    return (
      <Screen pad={[48, 16, 0]} back>
        <Skeleton w={120} h={34} />
        <Skeleton w="70%" h={22} style={{ marginTop: 8 }} />
        <Skeleton h={8} style={{ marginTop: 16 }} />
        <Skeleton h={120} r={14} style={{ marginTop: 16 }} />
        <Skeleton h={150} r={14} style={{ marginTop: 8 }} />
      </Screen>
    );
  }
  if (!order) {
    return (
      <Screen pad={[48, 16, 0]} back backTo={routes.business.counter as string}>
        <Headline size={28} style={{ marginTop: 8 }}>
          Order not found
        </Headline>
        <Text style={{ marginTop: 8 }}>This order is not on this device. Go back to the counter.</Text>
        <Button tone="out" full style={{ marginTop: 20 }} onPress={() => router.replace(routes.business.counter)}>
          Back to the counter
        </Button>
      </Screen>
    );
  }

  const st = counterStep(order);
  const done = order.status === "DELIVERED" || order.status === "CANCELLED";
  const shop = world.shops[order.shopId];

  const record = (method: "CASH" | "UPI") => {
    if (!client.mutate("payment.record", { orderId: order.id, method }).ok) return;
    haptic.success();
    toast(method === "CASH" ? `${inr(order.total)} cash taken for #${order.token}` : `${inr(order.total)} received by UPI for #${order.token}`, { tone: "ok" });
  };

  const print = () => {
    if (Platform.OS === "web") {
      window.print();
      return;
    }
    void Share.share({ title: `Bill for #${order.token}`, message: billText(order, shop?.name ?? "") }).catch(() => undefined);
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          {st ? (
            <Button size="lg" full tone={st.to === "DELIVERED" && order.status === "READY" ? "ink" : "signal"} haptic="none" onPress={() => step(order, st.to)} testID="order-step">
              {st.label}
            </Button>
          ) : (
            <Button size="lg" full tone="out" onPress={() => router.replace(routes.business.counter)}>
              Back to the counter
            </Button>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button size="sm" tone="out" icon="print" style={{ flex: 1 }} full onPress={print} accessibilityLabel="Print the bill">
              Print
            </Button>
            <Button size="sm" tone="out" icon="phone" style={{ flex: 1 }} full onPress={() => void Linking.openURL(`tel:+91${order.phone}`)} accessibilityLabel={`Call ${order.customer}`}>
              Call
            </Button>
            <RedOutline accessibilityLabel="Cancel the order" disabled={done} onPress={() => router.push(routes.business.cancelOrder(order.id))}>
              Cancel
            </RedOutline>
          </View>
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" onPress={() => back()} style={{ marginLeft: -10 }} />
        <Num size={30} style={{ flex: 1 }} accessibilityRole="header">
          #{order.token}
        </Num>
        <FlashOnChange value={statusChip(order).text} style={{ borderRadius: 999 }}>
          <Chip tone={statusChip(order).tone}>{statusChip(order).text}</Chip>
        </FlashOnChange>
      </View>
      <Text size={18} weight={600} style={{ marginTop: 4 }}>
        {order.customer}{" "}
        <Text size={14} weight={400} muted>
          {typeWord(order.type)}, ordered {time(order.createdAt)}
          {isToday(order.createdAt, now) ? "" : `, ${date(order.createdAt)}`}
        </Text>
      </Text>
      <Progress order={order} now={now} />
      <View style={{ marginTop: 16 }}>
        {order.lines.map((line) => {
          const food = world.items[line.itemId]?.food;
          return (
            <View key={line.itemId} style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.rule }}>
              {food ? <FoodMark food={food} /> : null}
              <Text weight={600} style={{ flex: 1 }}>
                {line.name}
              </Text>
              <Num size={17}>×{line.qty}</Num>
              <Num size={17} style={{ width: 64, textAlign: "right" }}>
                {inr(line.price * line.qty)}
              </Num>
            </View>
          );
        })}
      </View>
      {order.note ? (
        <Panel style={{ paddingVertical: 12, paddingHorizontal: 12, marginTop: 8 }}>
          <Text size={14}>
            <Text size={14} weight={600}>
              Note:
            </Text>{" "}
            {order.note}
          </Text>
        </Panel>
      ) : null}
      {order.status === "CANCELLED" && (
        <View style={{ backgroundColor: color.alertBg, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 12, marginTop: 8 }}>
          <Text size={14} weight={600} color={color.alert}>
            Cancelled: {order.cancelReason || "no reason given"}
          </Text>
        </View>
      )}
      <PaymentCard order={order} world={world} onRecord={record} />
      <Messages order={order} world={world} />
    </Screen>
  );
}

function Progress({ order, now }: { order: Order; now: number }) {
  const at = stageIndex(order.status);
  const since = stepAt(order, order.status) ?? order.updatedAt;
  const label = order.status === "DELIVERED" ? `${statusChip(order).text} at ${time(order.updatedAt)}` : order.status === "CANCELLED" ? `Cancelled at ${time(order.updatedAt)}` : null;
  return (
    <View accessible accessibilityLabel={label ?? `${STAGES[Math.max(0, at)].word} for ${mins(since, now) || "a moment"}`}>
      <View style={{ flexDirection: "row", gap: 4, marginTop: 8 }}>
        {STAGES.map((s, i) => (
          <Bar key={s.status} tint={order.status === "CANCELLED" ? color.alertBg : i < at || at === 4 ? color.leaf : i === at ? color.pending : color.rule} />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
        {label ? (
          <Text size={12} weight={600} color={order.status === "CANCELLED" ? color.alert : color.leaf}>
            {label}
          </Text>
        ) : (
          STAGES.map((s, i) => (
            <Text key={s.status} size={12} weight={i === at ? 600 : 400} color={i === at ? color.pending : color.smoke}>
              {i === at && at > 0 ? `${s.word} ${mins(since, now)}` : s.word}
            </Text>
          ))
        )}
      </View>
    </View>
  );
}

function Bar({ tint }: { tint: string }) {
  const reduce = useReduceMotion();
  const style = useAnimatedStyle(() => ({ backgroundColor: reduce ? tint : withTiming(tint, { duration: motion.t3 }) }), [tint, reduce]);
  return <Animated.View style={[{ flex: 1, height: 8, borderRadius: 4 }, style]} />;
}

function PaymentCard({ order, world, onRecord }: { order: Order; world: World; onRecord: (method: "CASH" | "UPI") => void }) {
  const shop = world.shops[order.shopId];
  const customer = world.customers[order.customerId];
  const payment = Object.values(world.payments).find((p) => p.orderId === order.id && p.status !== "FAILED");
  const pc = payChip(order);
  const since = customer ? new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "Asia/Kolkata" }).format(customer.firstAt) : "";
  const chip = order.pay === "COMPLETED" && payment ? `${order.method === "UPI" ? "UPI received" : order.method === "ONLINE" ? "Paid online" : "Cash taken"}, ${time(payment.at)}` : pc.text;
  return (
    <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 8, gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text size={14}>Payment</Text>
        <FlashOnChange value={order.pay} style={{ borderRadius: 999 }}>
          <Chip tone={pc.tone}>{chip}</Chip>
        </FlashOnChange>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Muted size={14} style={{ flex: 1 }}>
          {order.method === "UPI" ? `UPI to ${shop?.upi ?? "your UPI ID"}` : order.method === "ONLINE" ? "Online, through your payment account" : "Cash at the counter"}
        </Muted>
        <Num size={18}>{inr(order.total)}</Num>
      </View>
      {order.pay === "PENDING" && order.status !== "CANCELLED" && (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <Button size="sm" tone="out" full style={{ flex: 1 }} haptic="none" onPress={() => onRecord("CASH")} testID="cash-received">
              Cash received
            </Button>
            <Button size="sm" tone="out" full style={{ flex: 1 }} haptic="none" onPress={() => onRecord("UPI")} testID="upi-received">
              UPI received
            </Button>
        </View>
      )}
      <Rule style={{ marginVertical: 4 }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text size={14}>Customer</Text>
        <Text size={14} style={{ flexShrink: 1, textAlign: "right" }}>
          {customer ? `${customer.orders} ${customer.orders === 1 ? "order" : "orders"} since ${since}` : order.customer}
        </Text>
      </View>
      <Muted size={14}>
        {phoneText(order.phone)}. Order updates on WhatsApp: {customer?.updates ? "yes" : "no"}. Offers: {customer?.offers ? "yes" : "no"}.
      </Muted>
    </Card>
  );
}

function Messages({ order, world }: { order: Order; world: World }) {
  const client = useClient();
  const shop = world.shops[order.shopId];
  const customer = world.customers[order.customerId];
  const list = Object.values(world.messages)
    .filter((m) => m.orderId === order.id)
    .sort((a, b) => a.at - b.at);
  const fresh = useFresh(true, list.map((m) => m.id));
  if (!list.length) return null;
  return (
    <>
      <Muted size={13} weight={600} style={{ marginTop: 16 }}>
        WhatsApp updates
      </Muted>
      {list.map((m) => {
        const link = m.status === "FAILED" && customer ? waLink(customer.phone, m.text) : null;
        const line = (
          <View style={{ marginTop: 4 }}>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Icon name="chat" size={16} />
              <Text size={14} style={{ flex: 1 }}>
                {m.text.replace(`${shop?.name}: `, "")}
              </Text>
              <FlashOnChange value={m.status}>
                <Muted size={12}>{{ QUEUED: "Sending", SENT: "Sent", DELIVERED: "Delivered", READ: "Read", FAILED: "Not sent", CANCELLED: "Not sent", RECEIVED: "Reply" }[m.status]}</Muted>
              </FlashOnChange>
            </View>
            {link ? (
              <Button
                size="sm"
                tone="out"
                icon="chat"
                testID="send-by-hand"
                style={{ alignSelf: "flex-start", marginTop: 6, marginLeft: 24 }}
                onPress={() => {
                  void Linking.openURL(link).then(() => client.mutate("message.sent", { messageId: m.id })).catch(() => toast("WhatsApp didn't open on this phone", { tone: "bad" }));
                }}
              >
                Send on WhatsApp
              </Button>
            ) : null}
          </View>
        );
        return fresh(m.id) ? (
          <Arrive key={m.id} from="fade">
            {line}
          </Arrive>
        ) : (
          <View key={m.id}>{line}</View>
        );
      })}
    </>
  );
}

/** B18 as its own route: the cancel sheet over whatever screen opened it (B17, or B15's Decline). */
export function CancelOrder({ id }: { id: string }) {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const order = shopId ? findOrder(world, shopId, id) : null;
  useEffect(() => {
    if (ready && shopId && !order) back();
  }, [ready, shopId, order]);
  return order ? <CancelSheet order={order} world={world} /> : null;
}

/** B18 Cancel and refund: the reason the customer sees, and the refund when it was paid. */
function CancelSheet({ order, world }: { order: Order; world: World }) {
  const client = useClient();
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState(0);
  const [other, setOther] = useState("");
  const [error, setError] = useState("");
  const otherRef = useRef<TextInput>(null);
  const leave = useRef(false);

  // Close the sheet, then leave the cancel route once it has slid away.
  useEffect(() => {
    if (open || leave.current) return;
    leave.current = true;
    const t = setTimeout(() => back(order.id), 240);
    return () => clearTimeout(t);
  }, [open, order.id]);

  const paid = order.pay === "COMPLETED";
  const first = order.customer.split(" ")[0] || order.customer;
  const payment = Object.values(world.payments).find((p) => p.orderId === order.id && p.status === "COMPLETED");
  const closed = order.status === "CANCELLED" || order.status === "DELIVERED";

  const confirm = () => {
    const picked = cancelReason(reason, other);
    if (!picked.ok) {
      setError(picked.error);
      haptic.error();
      otherRef.current?.focus();
      return;
    }
    if (!client.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: picked.text }).ok) return;
    haptic.success();
    toast(paid ? (order.method === "ONLINE" ? `Order #${order.token} cancelled. ${inr(order.total)} goes back by itself.` : `Order #${order.token} cancelled and the refund marked sent. ${first} gets a WhatsApp message.`) : `Order #${order.token} cancelled. ${first} gets a WhatsApp message.`, { tone: "ok", ms: 4200 });
    setOpen(false);
  };

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label={`Cancel order #${order.token}`}>
      {closed ? (
        <>
          <Headline size={26}>
            Order #{order.token} is already {statusChip(order).text.toLowerCase()}
          </Headline>
          <Muted size={14} style={{ marginTop: 8 }}>
            {order.status === "CANCELLED" ? `Reason: ${order.cancelReason}` : "Finished orders can't be cancelled"}
          </Muted>
          <Button size="lg" tone="out" full style={{ marginTop: 16 }} onPress={() => setOpen(false)}>
            Back
          </Button>
        </>
      ) : (
        <>
          <Headline size={26}>Cancel order #{order.token}?</Headline>
          <Muted size={14} style={{ marginTop: 8 }}>
            {order.customer}, {inr(order.total)}, {paid ? `paid by ${order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash"}${payment ? `, confirmed by shop at ${time(payment.at)}` : ""}` : "not paid yet"}
          </Muted>
          <Text weight={600} style={{ marginTop: 16 }} nativeID="reason-label">
            Reason, shown to the customer
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabelledBy="reason-label">
            {REASONS.map((r, i) => {
              const on = i === reason;
              const Box = on ? Slip : Card;
              return (
                <Box
                  key={r}
                  role="button"
                  accessibilityLabel={r}
                  onPress={() => {
                    haptic.select();
                    setReason(i);
                    setError("");
                    if (i === REASONS.length - 1) setTimeout(() => otherRef.current?.focus(), 50);
                  }}
                  style={{ paddingVertical: on ? 12 : 13, paddingHorizontal: on ? 14 : 15, marginTop: 8, flexDirection: "row", gap: 12, alignItems: "center" }}
                >
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? color.ink : "#7C847A", alignItems: "center", justifyContent: "center" }}>
                    {on && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color.ink }} />}
                  </View>
                  <Text lh={1.35} style={{ flex: 1 }}>
                    {r}
                  </Text>
                </Box>
              );
            })}
          </View>
          {reason === REASONS.length - 1 && (
            <Field
              ref={otherRef}
              accessibilityLabel="Reason in your words"
              placeholder="For example: gas ran out"
              value={other}
              onChangeText={(t) => {
                setOther(t);
                setError("");
              }}
              invalid={Boolean(error)}
              returnKeyType="done"
              onSubmitEditing={confirm}
              style={{ marginTop: 8 }}
            />
          )}
          {error ? <ErrorText style={{ marginTop: 8 }}>{error}</ErrorText> : null}
          {paid && (
            <>
              <Text weight={600} style={{ marginTop: 16 }}>
                Refund {inr(order.total)}
              </Text>
              <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 8 }}>
                <Text size={14} lh={1.45}>
                  {order.method === "UPI" ? (
                    <>
                      <Text size={14} weight={600}>
                        Send it back from your UPI app
                      </Text>{" "}
                      to the UPI ID that paid (ref <Num size={15}>{payment?.ref ?? "on the payment"}</Num>), then tap the button below. {first} gets a WhatsApp message.
                    </>
                  ) : order.method === "ONLINE" ? (
                    <>
                      <Text size={14} weight={600}>
                        It goes back by itself
                      </Text>{" "}
                      through your payment account, to the account that paid. {first} gets a WhatsApp message.
                    </>
                  ) : (
                    <>
                      <Text size={14} weight={600}>
                        Give {inr(order.total)} back in cash
                      </Text>{" "}
                      at the counter, then tap the button below. {first} gets a WhatsApp message.
                    </>
                  )}
                </Text>
              </Card>
            </>
          )}
          <View style={{ gap: 8, marginTop: 16 }}>
            <Button size="lg" tone="danger" full haptic="none" onPress={confirm} testID="confirm-cancel">
              {paid ? (order.method === "UPI" ? `Open UPI app to refund ${inr(order.total)}` : `Cancel and refund ${inr(order.total)}`) : `Cancel order #${order.token}`}
            </Button>
            <Button size="lg" tone="out" full onPress={() => setOpen(false)}>
              Keep the order
            </Button>
          </View>
        </>
      )}
    </Sheet>
  );
}

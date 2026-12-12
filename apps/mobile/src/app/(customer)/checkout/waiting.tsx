import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { inr } from "@shared/sync/format";
import { cleanPhone, isService, phonePattern } from "@shared/sync/model";
import { Act, Button, Card, Clay, color, haptic, Headline, Icon, LiveDot, Muted, Night, Num, Panel, Screen, Text, toast } from "@/ui";
import { refresh, SYNC_MODE, useClient } from "@/sync";
import { billing, openPayment } from "@/sync/billing";
import { routes } from "@/routes";
import { orderByKey, orderKey, upiLink } from "@/screens/customer/data";
import { doneHref, payHeld, placeOrder } from "@/screens/customer/actions";
import { useTarget } from "@/screens/customer/hooks";
import { Empty, Loading, TitleBar } from "@/screens/customer/kit";
import { getShopState, setCheckout } from "@/screens/customer/store";

const remote = SYNC_MODE === "remote";

/** Leaves checkout for the order's own screen, so Back goes Home instead of to the payment. */
function finishAt(href: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.push(href);
}

/**
 * C09 Waiting for payment. Real money: the order goes to the shop now, unpaid; the phone opens
 * the UPI app with a upi://pay link (the shop's UPI ID, the amount, the order); this screen moves
 * on when the shop confirms the money arrived. The demo simulates the payment in a few seconds.
 */
export default function Waiting() {
  const { order: orderParam } = useLocalSearchParams<{ order?: string }>();
  const client = useClient();
  const t = useTarget(orderParam);
  const done = useRef(false);
  const placing = useRef(false);
  const opened = useRef(false);
  const { ready, shop, order, q } = t;
  const valid = Boolean(ready && shop && (order || q?.count) && (order || phonePattern.test(cleanPhone(t.checkout.phone))));

  const openUpi = (target = order) => {
    if (!shop || !target) return;
    if (Platform.OS === "web") {
      toast(`Open your UPI app on your phone and pay ${inr(target.total)} to ${shop.upi}`, { tone: "info", ms: 5000 });
      return;
    }
    void Linking.openURL(upiLink(shop, target)).catch(() => toast("No UPI app opened. Install one (Google Pay, PhonePe, Paytm, BHIM) or pay at the counter.", { tone: "bad", ms: 5000 }));
  };

  /** "I've paid", or the demo's simulated success. */
  const succeed = () => {
    if (done.current || !shop) return;
    const s = getShopState();
    const target = orderParam ?? s.checkout.held;
    const held = target ? orderByKey(client.getSnapshot().world, target) : null;
    if (held && held.pay === "PENDING") {
      done.current = true;
      payHeld(held.id, held.shopId);
      // Real money: the shop is told at once to check its UPI app (payment.claim); it taps Received.
      if (remote && !held.claim?.open) client.mutate("payment.claim", { orderId: held.id });
      // Real money: the shop's confirmation (not this tap) marks it paid; the order screen shows when.
      toast(remote ? `Thanks. ${shop.name} confirms your ${inr(held.total)} when it reaches them.` : `${inr(held.total)} paid to ${shop.name}`, { tone: "ok", ms: remote ? 4500 : undefined });
      if (!remote) haptic.success();
      finishAt(doneHref(shop, orderKey(held), !held.slot && isService(shop.kind)));
      return;
    }
    if (!s.cart.lines.length) return;
    done.current = true;
    const queue = s.cart.queue;
    const r = placeOrder(client, shop, s.cart, "UPI", true);
    if (r.ok) {
      haptic.success();
      finishAt(doneHref(shop, r.key, queue));
    } else done.current = false;
  };
  const succeedRef = useRef(succeed);
  useEffect(() => {
    succeedRef.current = succeed;
  });

  // Demo: the payment confirms by itself.
  useEffect(() => {
    if (!valid || remote) return;
    const timer = setTimeout(() => succeedRef.current(), 4_500);
    return () => clearTimeout(timer);
  }, [valid]);

  // Real money: place the order unpaid, then open the UPI app with it.
  useEffect(() => {
    if (!remote || !valid || order || placing.current || !shop) return;
    placing.current = true;
    const r = placeOrder(client, shop, getShopState().cart, "UPI", false);
    if (!r.ok) {
      placing.current = false;
      return;
    }
    setCheckout({ held: r.id });
    router.setParams({ order: r.key });
  }, [valid, order, shop, client]);
  useEffect(() => {
    if (!remote || !order || !shop || opened.current) return;
    opened.current = true;
    openUpi(order);
  });

  // The shop confirmed the money: on to the order.
  const placed = remote && orderParam ? orderByKey(t.world, orderParam) : null;
  const placedShop = placed ? t.world.shops[placed.shopId] : null;
  useEffect(() => {
    if (!placed || !placedShop || placed.pay !== "COMPLETED" || done.current) return;
    done.current = true;
    setCheckout({ held: null, failedAt: null });
    haptic.success();
    toast(`${inr(placed.total)} paid to ${placedShop.name}`, { tone: "ok" });
    finishAt(doneHref(placedShop, orderKey(placed), !placed.slot && isService(placedShop.kind)));
  }, [placed, placedShop]);

  if (!ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (!valid || !shop)
    return (
      <Screen back>
        <Empty title="Nothing to pay for" text="Your cart is empty and no order is waiting for payment" />
      </Screen>
    );
  const amount = order ? order.total : (q?.total ?? 0);

  const fail = () => {
    if (done.current) return;
    done.current = true;
    haptic.error();
    if (order) setCheckout({ held: order.id, failedAt: Date.now() });
    else {
      // The order waits at the counter, unpaid, while the customer tries again or pays there.
      const r = placeOrder(client, shop, getShopState().cart, "CASH", false);
      if (!r.ok) {
        done.current = false;
        return;
      }
      setCheckout({ held: r.id, failedAt: Date.now() });
    }
    router.replace(routes.customer.failed);
  };

  const payLater = () => {
    if (done.current) return;
    done.current = true;
    if (order) {
      setCheckout({ held: null, failedAt: null });
      finishAt(doneHref(shop, orderKey(order), !order.slot && isService(shop.kind)));
      return;
    }
    const s = getShopState();
    const queue = s.cart.queue;
    const r = placeOrder(client, shop, s.cart, "CASH", false);
    if (r.ok) finishAt(doneHref(shop, r.key, queue));
    else done.current = false;
  };
  const counter = shop.kind === "clinic" ? "Pay at the clinic instead" : shop.kind === "salon" ? "Pay at the salon instead" : "Pay at the counter instead";

  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={succeed} haptic="none">
            I&apos;ve paid
          </Button>
          <Button size="lg" tone="out" full onPress={() => (remote ? openUpi() : toast("Demo: no UPI app opens here. The payment confirms by itself.", { tone: "info" }))}>
            Open UPI app again
          </Button>
          <Button size="sm" tone="ghost" full onPress={payLater}>
            {counter}
          </Button>
        </>
      }
    >
      <TitleBar title="Pay" back={routes.customer.pay(order ? orderKey(order) : undefined)} />
      <Night style={{ borderRadius: 18, padding: 20, marginTop: 12 }}>
        <Clay name="hourglass_not_done" size={72} style={{ position: "absolute", right: 16, top: 20, transform: [{ rotate: "-8deg" }] }} />
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }} accessibilityRole="text" accessibilityLiveRegion="polite">
          <LiveDot />
          <Text size={15}>Waiting for your UPI app</Text>
        </View>
        <Num size={52} lh={1} style={{ marginTop: 12 }}>
          {inr(amount)}
        </Num>
        <Text size={14} muted style={{ marginTop: 8 }}>
          To {shop.upi}
          {order ? `, ${isService(shop.kind) ? "booking" : "order"} #${order.token}` : ""}
        </Text>
      </Night>
      <Headline size={24} style={{ marginTop: 24 }}>
        Finish in your UPI app
      </Headline>
      <View style={{ marginTop: 12, gap: 8, paddingLeft: 4 }} accessibilityRole="list">
        {[`Check the name says ${shop.name}`, "Enter your UPI PIN", "Come back here"].map((line, i) => (
          <Text key={line}>
            {i + 1}. {line}
          </Text>
        ))}
      </View>
      {remote && order && shop.autoConfirm ? <PayOnline orderId={order.id} orderKey={orderKey(order)} /> : null}
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 20, backgroundColor: color.pendingBg, flexDirection: "row", gap: 12 }}>
        <Icon name="alert" size={18} color="#5C3D00" style={{ marginTop: 2 }} />
        <Text size={14} lh={1.5} color="#5C3D00" style={{ flex: 1 }}>
          <Text size={14} weight={700} color="#5C3D00">
            Don&apos;t pay twice.
          </Text>{" "}
          If money left your account, tap I&apos;ve paid. The shop sees it in their bank and confirms your order.
        </Text>
      </Panel>
      {!remote && (
        <Text size={13} muted center style={{ marginTop: 16 }}>
          Demo: this payment confirms by itself in a few seconds.{" "}
          <Act weight={600} color={color.ink} onPress={fail}>
            Show a failed payment
          </Act>
        </Text>
      )}
    </Screen>
  );
}

/**
 * Shops with payments checked automatically (Pro): pay through the shop's own gateway instead.
 * The order shows paid when the gateway tells the server, which reaches this screen by sync.
 */
function PayOnline({ orderId, orderKey: key }: { orderId: string; orderKey: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const started = await billing.payOrder(orderId, key);
      await openPayment(started.url);
      const seen = await billing.orderPayment(started.id).catch(() => null);
      if (seen?.status === "failed") toast("The payment didn't go through. Nothing was charged.", { tone: "bad" });
      else if (seen?.status !== "paid") toast("Waiting for the bank. The order shows paid when it goes through.", { tone: "info", ms: 5000 });
      await refresh();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ paddingVertical: 14, paddingHorizontal: 16, marginTop: 16 }}>
      <Text weight={600}>Or pay online</Text>
      <Muted size={14} style={{ marginTop: 4 }}>
        UPI, card or netbanking through the shop&apos;s payment account. The order shows paid as soon as it goes through.
      </Muted>
      <Button tone="out" size="sm" busy={busy} style={{ marginTop: 12 }} onPress={() => void go()}>
        Pay online
      </Button>
    </Card>
  );
}

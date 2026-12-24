import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { gstRateOf, isService, istDay, type Shop } from "@shared/sync/model";
import { offerAmount, offerWords, shownOffer } from "@shared/sync/offers";
import { Act, arrive, Button, Chip, color, ErrorText, FoodMark, haptic, Num, Panel, Screen, Seg, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useAccount, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { cartType, laterOptions, orderByKey, orderTypes, shortDate, type Quote } from "@/screens/customer/data";
import { useTarget } from "@/screens/customer/hooks";
import { Empty, Loading, Stepper, TitleBar } from "@/screens/customer/kit";
import { markCheckoutAfterSignIn, takeCheckoutAfterSignIn } from "@/screens/customer/sign-in-flow";
import { getShopState, setCart, setQty, startCart } from "@/screens/customer/store";

/**
 * C05 Cart: quantities, how and when, the shop's offer, and the totals exactly as the order will
 * be priced. Kept on the phone (AsyncStorage). `reorder` fills it from an earlier order.
 */
export default function Cart() {
  const { reorder } = useLocalSearchParams<{ reorder?: string }>();
  const { world } = useSnapshot();
  const { ready, shop, q, cart } = useTarget();
  const now = useClock(30_000);
  const reduce = useReduceMotion();
  const [picking, setPicking] = useState(false);
  const filled = useRef(false);
  // Orders belong to an account: a guest signs in or creates one, then checkout opens by itself.
  const { loaded, account } = useAccount();
  const guest = loaded && !account;
  useFocusEffect(
    useCallback(() => {
      if (account && takeCheckoutAfterSignIn()) router.push(routes.customer.checkout);
    }, [account])
  );

  useEffect(() => {
    if (!reorder || filled.current || !ready) return;
    const order = orderByKey(world, reorder);
    if (!order) return;
    filled.current = true;
    const lines = order.lines.filter((l) => world.items[l.itemId]?.available).map((l) => ({ itemId: l.itemId, qty: l.qty }));
    if (!lines.length) {
      toast("Those items aren't available right now", { tone: "info" });
      return;
    }
    const kind = world.shops[order.shopId]?.kind ?? "tiffin";
    startCart(order.shopId, lines, isService(kind) ? { type: "SERVICE_AT_LOCATION" } : {});
  }, [reorder, ready, world]);

  if (!ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (!shop || !q || !q.count)
    return (
      <Screen back>
        <Empty title="Your cart is empty" text="Pick a shop and add something. Your cart stays here even if you close the app." />
      </Screen>
    );

  const service = isService(shop.kind);
  const types = orderTypes(shop);
  const type = cartType(shop, cart.type);
  const today = istDay(now);
  const offer = shownOffer(world.offers, shop.id, today);
  const prepAt = now + shop.prepMinutes * 60_000;
  const options = laterOptions(shop, now);
  const closed = !shop.open || shop.status !== "APPROVED";
  const needsTime = service && !cart.queue && (!cart.slot || cart.slot < now);
  const blocked = closed ? `${shop.name} is closed right now.` : (q.problem ?? (q.offerError ? "Remove the offer code to continue." : needsTime ? "Choose a time first." : null));

  return (
    <Screen
      onRefresh={refresh}
      dock={
        <>
          {blocked ? <ErrorText style={{ textAlign: "center" }}>{blocked}</ErrorText> : null}
          <Button
            size="lg"
            full
            disabled={!!blocked}
            onPress={() => {
              if (guest) markCheckoutAfterSignIn();
              router.push(guest ? routes.customer.signIn : routes.customer.checkout);
            }}
          >
            {guest ? "Sign in to continue" : "Continue"}
          </Button>
        </>
      }
    >
      <TitleBar title={service ? "Your booking" : "Your order"} back={service ? routes.customer.book(shop.slug) : routes.customer.shop(shop.slug)} />
      <Text size={14} muted style={{ marginTop: 4 }}>
        {shop.name}, {shop.area}
      </Text>
      <LayoutAnimationConfig skipEntering>
        <View style={{ marginTop: 8 }}>
          {q.lines.map((l) => (
            <Animated.View key={l.item.id} entering={reduce ? undefined : arrive.fade} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.rule }}>
                {l.item.food ? <FoodMark food={l.item.food} /> : null}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight={600}>{l.item.name}</Text>
                  {l.note ? (
                    <Text size={13} muted>
                      {l.note}
                    </Text>
                  ) : null}
                  {l.problem ? (
                    <Text size={13} weight={600} color={color.alert} accessibilityRole="alert">
                      {l.problem}
                    </Text>
                  ) : null}
                </View>
                {service ? (
                  <Text size={14}>
                    <Act weight={600} onPress={() => setCart((c) => ({ lines: c.lines.filter((x) => x.itemId !== l.item.id) }))}>
                      Remove
                    </Act>
                  </Text>
                ) : (
                  <Stepper size="sm" value={l.qty} name={l.item.name} max={l.item.stock ?? 50} onChange={(n) => setQty(shop.id, l.item.id, n)} />
                )}
                <Num size={17} style={{ width: 60, textAlign: "right" }}>
                  {inr(l.amount)}
                </Num>
              </View>
            </Animated.View>
          ))}
        </View>
      </LayoutAnimationConfig>
      {service ? (
        <Text size={15} style={{ marginTop: 16 }}>
          {cart.queue ? "Today's queue" : cart.slot ? `${shortDate(cart.slot)}, ${time(cart.slot)}` : "No time chosen yet"}.{" "}
          <Act weight={600} onPress={() => router.push(routes.customer.book(shop.slug))}>
            Change
          </Act>
        </Text>
      ) : (
        <>
          {types.length > 1 && (
            <>
              <Text size={15} weight={600} style={{ marginTop: 20 }}>
                How do you want it?
              </Text>
              <Seg
                label="Order type"
                items={types.map((t) => t.label)}
                index={Math.max(
                  0,
                  types.findIndex((t) => t.type === type),
                )}
                onChange={(i) => setCart({ type: types[i].type })}
                style={{ marginTop: 8 }}
              />
            </>
          )}
          <Text size={15} weight={600} style={{ marginTop: 16 }}>
            When?
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="When" style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <WhenCard
              on={!cart.later}
              title="Now"
              sub={`Ready about ${time(prepAt)}`}
              onPress={() => {
                setCart({ later: null });
                setPicking(false);
              }}
            />
            <WhenCard
              on={!!cart.later}
              title="Later today"
              sub={cart.later ? time(cart.later) : options.length ? "Pick a time" : "Closing soon"}
              disabled={!options.length}
              onPress={() => {
                setPicking(true);
                if (!getShopState().cart.later && options[0]) setCart({ later: options[0] });
              }}
            />
          </View>
          {(picking || !!cart.later) && options.length > 0 && (
            <Animated.View entering={arrive.fade}>
              <Text size={15} weight={600} style={{ marginTop: 12 }}>
                Ready at
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Ready at" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                {options.map((t) => {
                  const on = cart.later === t;
                  return (
                    <Pressable
                      key={t}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        haptic.select();
                        setCart({ later: t });
                      }}
                      style={{
                        width: "23.2%",
                        height: 40,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 8,
                        borderWidth: on ? 2 : 1,
                        borderColor: on ? color.ink : color.rule,
                        backgroundColor: on ? color.signal : color.paper,
                      }}
                    >
                      <Num size={15}>{time(t).replace(/ (am|pm)$/, "")}</Num>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          )}
        </>
      )}
      {(cart.offerCode || offer) && (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {cart.offerCode ? (
            <>
              <Chip tone={q.offerError ? "bad" : "ok"}>{cart.offerCode}</Chip>
              <Text size={14} style={{ flex: 1 }} accessibilityRole={q.offerError ? "alert" : undefined}>
                {q.offerError ?? (q.offer ? `${offerAmount(q.offer)} applied` : "")}
              </Text>
              <Text size={14}>
                <Act weight={600} onPress={() => setCart({ offerCode: "" })}>
                  Remove
                </Act>
              </Text>
            </>
          ) : offer ? (
            <>
              <Text size={14} style={{ flex: 1 }}>
                <Text size={14} weight={700}>
                  {offer.code}
                </Text>
                : {offerWords(offer, today)}
              </Text>
              <Text size={14}>
                <Act weight={600} onPress={() => setCart({ offerCode: offer.code })}>
                  Apply
                </Act>
              </Text>
            </>
          ) : null}
        </Panel>
      )}
      <Totals shop={shop} q={q} />
    </Screen>
  );
}

function WhenCard({ on, title, sub, onPress, disabled }: { on: boolean; title: string; sub: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ flex: 1, borderWidth: on ? 2 : 1, borderColor: on ? color.ink : color.rule, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, margin: on ? 0 : 1, opacity: disabled ? 0.5 : 1 }}
    >
      <Text weight={700}>{title}</Text>
      <Text size={13} muted>
        {sub}
      </Text>
    </Pressable>
  );
}

/** Item total, offer, GST, delivery and "To pay", as order.place will charge it. */
function Totals({ shop, q }: { shop: Shop; q: Quote }) {
  const row = { flexDirection: "row", justifyContent: "space-between", gap: 12, alignItems: "baseline" } as const;
  return (
    <View style={{ marginTop: 16, gap: 8 }}>
      <View style={row}>
        <Text size={15}>Item total</Text>
        <Num size={17}>{inr(q.subtotal)}</Num>
      </View>
      {q.discount > 0 && (
        <View style={row}>
          <Text size={15} green>
            Offer {q.offerCode}
          </Text>
          <Num size={17} color={color.leaf}>
            {inr(-q.discount)}
          </Num>
        </View>
      )}
      {q.gst > 0 && (
        <View style={row}>
          <Text size={15} style={{ flex: 1 }}>
            GST {gstRateOf(shop) / 100}% (GSTIN {shop.gstin})
          </Text>
          <Num size={17}>{inr(q.gst)}</Num>
        </View>
      )}
      {q.deliveryFee > 0 && (
        <View style={row}>
          <Text size={15}>Delivery</Text>
          <Num size={17}>{inr(q.deliveryFee)}</Num>
        </View>
      )}
      {q.platformFee > 0 && (
        <View style={row}>
          <View style={{ flex: 1 }}>
            <Text size={15}>Handling fee</Text>
            <Text size={13} style={{ color: color.smoke }}>
              For VyapaarMate, which runs this ordering
            </Text>
          </View>
          <Num size={17}>{inr(q.platformFee)}</Num>
        </View>
      )}
      <View style={[row, { borderTopWidth: 2, borderTopColor: color.ink, paddingTop: 8, marginTop: 4 }]}>
        <Text size={15} weight={700}>
          To pay
        </Text>
        <Num size={22}>{inr(q.total)}</Num>
      </View>
    </View>
  );
}

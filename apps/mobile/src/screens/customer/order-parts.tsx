import { router } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { isService, type Order, type Shop } from "@shared/sync/model";
import { Screen } from "@/ui";
import { routes } from "@/routes";
import { readyAtTime, sentence } from "./data";
import { Empty, Loading } from "./kit";
import { setCheckout, startCart, useShopState } from "./store";
import { stepWord } from "./words";

/** What the order's payment line says (C11). */
export function payLine(shop: Shop, order: Order) {
  const where = shop.kind === "clinic" ? "at the clinic" : shop.kind === "salon" ? "at the salon" : "at the counter";
  if (order.pay === "COMPLETED") return order.method === "UPI" ? `${inr(order.total)} paid by UPI` : order.method === "ONLINE" ? `${inr(order.total)} paid online` : `${inr(order.total)} paid in cash`;
  if (order.pay === "REFUNDED") return `${inr(order.total)} refunded to your UPI account`;
  if (order.method === "UPI" && order.status !== "CANCELLED") return `${inr(order.total)} sent by UPI; the shop will confirm it`;
  return `Pay ${inr(order.total)} ${where}`;
}

/** C12's big words and the line under them, for each step. */
export function trackHeadline(shop: Shop, order: Order) {
  const h = headlineOf(shop, order);
  return { big: h.big, text: sentence(h.text) };
}

function headlineOf(shop: Shop, order: Order) {
  const at = `${shop.name}, ${shop.area}`;
  switch (order.status) {
    case "NEW":
      return { big: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept", text: `${shop.name} usually answers within a few minutes.` };
    case "ACCEPTED":
    case "PREPARING":
      return {
        big: stepWord(shop.kind, order.status, order.type),
        text:
          order.type === "DELIVERY"
            ? `Ready about ${readyAtTime(shop, order)}, then on its way to you.`
            : `Ready about ${order.slot ? time(order.slot) : readyAtTime(shop, order)}. Show token ${order.token} at the counter of ${at}.`,
      };
    case "READY":
      return { big: stepWord(shop.kind, "READY", order.type), text: order.type === "DELIVERY" ? `${shop.name} has sent it. Keep your phone near you.` : `Show token ${order.token} at the counter of ${at}.` };
    case "DELIVERED":
      return { big: stepWord(shop.kind, "DELIVERED", order.type), text: `Thank you for ordering from ${shop.name}.` };
    default:
      return { big: "Cancelled", text: `${order.cancelReason || "This order was cancelled."}${order.pay === "REFUNDED" ? " Your UPI payment goes back to the same account." : ""}` };
  }
}

/** A just-placed order the shop refused (an item sold out on the way, the shop closed): nothing charged, try again. */
export function Refused() {
  const { checkout } = useShopState();
  return (
    <Screen back>
      <Empty
        title="The shop couldn't take this order"
        text="Something changed while it was on its way, like an item selling out. Nothing was charged. Your items are ready to try again."
        clay="cross_mark"
        action="Back to my cart"
        onPress={() => {
          const last = checkout.last;
          if (last) startCart(last.shopId, last.lines);
          setCheckout({ last: null });
          router.replace(routes.customer.cart());
        }}
      />
    </Screen>
  );
}

/** The state an order screen is in before it can show the order. */
export function OrderGate({ ready, refused, missing, night }: { ready: boolean; refused: boolean; missing: boolean; night?: boolean }) {
  if (refused) return <Refused />;
  if (missing)
    return (
      <Screen back night={night}>
        <Empty title="This order isn't here" text="The link may be old, or the order belongs to another number. Your orders are in the Orders tab." action="See your orders" href={routes.customer.orders} clay="receipt" />
      </Screen>
    );
  void ready;
  return (
    <Screen night={night}>
      <Loading night={night} />
    </Screen>
  );
}

import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import type { Order } from "@shared/sync/model";
import { haptic, toast } from "@/ui";
import { currentAccount, useClient } from "@/sync";
import { routes } from "@/routes";
import { firstName } from "./ops";
import { setOps } from "./ops-store";

/** Who tapped Received on this phone (the signed-in person's first name). */
export function tapper() {
  const name = currentAccount()?.name;
  return name ? firstName(name) : "you";
}

/**
 * Records money the owner has seen arrive (payment.record), remembers who tapped on this phone,
 * buzzes, and offers the payment. As the website's useReceive (B26).
 */
export function useReceive() {
  const client = useClient();
  return (order: Order, method: Order["method"] = order.method, ref?: string) => {
    const result = client.mutate("payment.record", { orderId: order.id, method, ...(ref ? { ref } : {}) });
    if (!result.ok) return false;
    haptic.success();
    setOps(order.shopId, (s) => ({ taps: { ...s.taps, [order.id]: { by: tapper(), at: Date.now() } } }));
    toast(`${inr(order.total)} ${method === "CASH" ? "cash taken" : "received"} for #${order.token}`, {
      tone: "ok",
      action: { label: "View", onPress: () => router.push(routes.business.payment(`p_${result.id}`)) },
    });
    return true;
  };
}

import { canMove, type Order, type OrderStatus } from "@shared/sync/model";
import { haptic, toast } from "@/ui";
import { useClient } from "@/sync";
import { statusChip } from "./live";
import { stepWords } from "./orders";

/** Moves an order one step (accept, ready, done) with the website's checks and words. */
export function useOrderStep() {
  const client = useClient();
  return (order: Order, to: OrderStatus) => {
    if (!canMove(order.status, to)) {
      toast(`Order #${order.token} is ${statusChip(order).text.toLowerCase()}; that step isn't open`, { tone: "info" });
      return false;
    }
    const result = client.mutate("order.status", { orderId: order.id, status: to });
    if (!result.ok) return false; // The engine shows why as a toast.
    haptic.success();
    toast(stepWords(order, to), { tone: "ok" });
    return true;
  };
}

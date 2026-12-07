import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Modal, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { inr } from "@shared/sync/format";
import { Chip, color, haptic, IconButton, night, ThemeContext, toast, useReduceMotion } from "@/ui";
import { isBusiness, useAccount, useBusinessId, useClient, useSnapshot, useSyncEvents } from "@/sync";
import { routes } from "@/routes";
import { LANG_CODE, receivedWords, ringingOrder, spokenPayment } from "./alerts";
import { NewOrderBody } from "./new-order";
import { chime, soundNote, speak } from "./sound";
import { soundboxStore } from "./stores";

// ---------- screens that must not ring (kitchen wall, waiting-room TV, the PIN pad, B15 itself) ----------

let quiet = 0;
const quietListeners = new Set<() => void>();
const subscribeQuiet = (listener: () => void) => {
  quietListeners.add(listener);
  return () => {
    quietListeners.delete(listener);
  };
};

/** While this screen shows, new orders don't pop up over it (they still count and buzz on the tab bar). */
export function useQuietAlerts() {
  useFocusEffect(
    useCallback(() => {
      quiet += 1;
      quietListeners.forEach((l) => l());
      return () => {
        quiet -= 1;
        quietListeners.forEach((l) => l());
      };
    }, [])
  );
}

// ---------- when the internet went (BA06) ----------

let offlineSince: number | null = null;
const offlineListeners = new Set<() => void>();
const subscribeOffline = (listener: () => void) => {
  offlineListeners.add(listener);
  return () => {
    offlineListeners.delete(listener);
  };
};

export function useOfflineSince() {
  return useSyncExternalStore(subscribeOffline, () => offlineSince, () => offlineSince);
}

/**
 * The business app's live layer, mounted once over every business screen: a customer's new order
 * rings (buzz, chime, the B15 alert slides up over whatever tab is open) until someone accepts,
 * declines or closes it; the soundbox reads gateway-confirmed UPI payments aloud (BA05).
 */
export function BusinessLive() {
  const { account } = useAccount();
  const shopId = useBusinessId();
  const active = isBusiness(account) && Boolean(shopId);
  const client = useClient();
  const { world, status } = useSnapshot();
  const [queue, setQueue] = useState<string[]>([]);
  const hushed = useSyncExternalStore(subscribeQuiet, () => quiet > 0, () => quiet > 0);

  useEffect(() => {
    const next = status === "offline" ? (offlineSince ?? Date.now()) : null;
    if (next === offlineSince) return;
    offlineSince = next;
    offlineListeners.forEach((l) => l());
  }, [status]);

  useSyncEvents(
    (event, own) => {
      if (!active) return;
      const now = client.getSnapshot().world;
      const order = ringingOrder(event, own, shopId, now);
      if (order) {
        haptic.warning();
        chime("order");
        setQueue((q) => (q.includes(order.id) ? q : [...q, order.id]));
        return;
      }
      const payment = spokenPayment(event, own, shopId);
      const box = soundboxStore.get();
      if (payment && box.on) {
        chime("paid");
        const first = payment.payer.split(" ")[0] || payment.payer;
        soundboxStore.set((s) => ({ ...s, last: { amount: payment.amount, payer: first, at: payment.at } }));
        if (!speak(receivedWords(payment.amount, box.lang), LANG_CODE[box.lang])) void soundNote(`${inr(payment.amount)} received`, `From ${first} by UPI, order #${payment.token}`);
      }
    },
    [active, shopId, client]
  );

  // Only orders still waiting ring; one accepted on another device drops out by itself.
  const waiting = queue.map((id) => world.orders[id]).filter((o) => o && o.status === "NEW");
  const current = active && !hushed ? (waiting[waiting.length - 1] ?? null) : null;
  const currentId = current?.id ?? null;

  // Rings again every 4 seconds, 12 times at most, as the website's counter does.
  useEffect(() => {
    if (!currentId) return;
    let rings = 1;
    const timer = setInterval(() => {
      if (rings++ >= 12) clearInterval(timer);
      else {
        haptic.warning();
        chime("order");
      }
    }, 4_000);
    return () => clearInterval(timer);
  }, [currentId]);

  const dismiss = (id: string) => setQueue((q) => q.filter((x) => x !== id));

  return (
    <NewOrderAlert
      open={Boolean(current)}
      count={waiting.length}
      onClose={() => current && dismiss(current.id)}
      body={
        current ? (
          <NewOrderBody
            order={current}
            world={world}
            onAccept={() => {
              const result = client.mutate("order.status", { orderId: current.id, status: "ACCEPTED" });
              if (result.ok) toast(`Order #${current.token} accepted`, { tone: "ok" });
              dismiss(current.id);
            }}
            onDecline={() => {
              dismiss(current.id);
              router.push(routes.business.cancelOrder(current.id));
            }}
          />
        ) : null
      }
    />
  );
}

/** The alert's night stage, sliding up over everything; Android back and the close button put it away. */
function NewOrderAlert({ open, count, onClose, body }: { open: boolean; count: number; onClose: () => void; body: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  return (
    <Modal visible={open} animationType={reduce ? "none" : "slide"} transparent={false} statusBarTranslucent onRequestClose={onClose}>
      <ThemeContext.Provider value={night}>
        <View accessibilityViewIsModal accessibilityLabel="New order" style={{ flex: 1, backgroundColor: color.ink, paddingTop: Math.max(insets.top, 20) + 44, paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 12 }}>
          <View style={{ position: "absolute", top: Math.max(insets.top, 20), left: 8, right: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <IconButton name="close" label="Close, keep it on the counter" onPress={onClose} color={color.paper} />
            {count > 1 && <Chip tone="new">{`${count} new`}</Chip>}
          </View>
          <View style={{ flex: 1, width: "100%", maxWidth: 560, alignSelf: "center" }}>{body}</View>
        </View>
      </ThemeContext.Provider>
    </Modal>
  );
}

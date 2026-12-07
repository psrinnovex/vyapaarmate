import { useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { time } from "@shared/sync/format";
import type { Shop } from "@shared/sync/model";
import { Button, Card, Chip, Headline, Panel, Reveal, Screen, ShopBoard, Text, toast } from "@/ui";
import { refresh, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { lastOrderLine } from "@/screens/customer/account-data";
import { useMyOrders } from "@/screens/customer/hooks";
import { useShopState } from "@/screens/customer/store";

/**
 * W26 No internet, with the shop page saved on the phone (?shop=<slug>, or the last shop opened):
 * the shop's board and the last order as last seen. Try again pulls, then opens the shop.
 * (CA11 is the general offline screen.)
 */
export default function OfflineShop() {
  const params = useLocalSearchParams<{ shop?: string }>();
  const snap = useSnapshot();
  const { profile } = useShopState();
  const { orders } = useMyOrders();
  const [busy, setBusy] = useState(false);
  const online = snap.status !== "offline";
  const status = useRef(snap.status);
  useEffect(() => {
    status.current = snap.status;
  }, [snap.status]);
  const slug = params.shop ?? profile.lastShop;
  const shop = slug ? (Object.values(snap.world.shops).find((s) => s.slug === slug || s.id === slug) ?? null) : null;
  // The last order at this shop; with no shop, the last order anywhere and its shop.
  const last = (shop ? orders.find((o) => o.shopId === shop.id) : orders[0]) ?? null;
  const lastShop: Shop | null = last ? (snap.world.shops[last.shopId] ?? null) : null;
  const board = shop ?? lastShop;

  const retry = async () => {
    setBusy(true);
    await refresh();
    setBusy(false);
    if (status.current === "offline") {
      toast("Still offline. We'll keep trying.", { tone: "info" });
      return;
    }
    if (shop) router.replace(routes.customer.shop(shop.slug));
    else if (router.canGoBack()) router.back();
    else router.replace(routes.customer.home);
  };

  return (
    <Screen
      pad={[60, 20, 0]}
      dock={
        <Button tone="ink" size="lg" full busy={busy} onPress={retry}>
          Try again
        </Button>
      }
    >
      <Chip tone={online ? "ok" : "wait"} icon={online ? "check" : "wifioff"}>
        {online ? "Back online" : "Offline"}
      </Chip>
      <Headline size={34} style={{ marginTop: 16 }}>
        {online ? "You're back online" : "No internet right now"}
      </Headline>
      <Text style={{ marginTop: 12 }}>{shop ? "This shop page was saved on your phone, so you can still see the menu and your last order." : "Pages you opened were saved on your phone, so you can still see them."}</Text>
      {board || last ? (
        <Reveal>
          <Card style={{ padding: 16, marginTop: 20 }}>
            {board ? <ShopBoard shop={board} size={13} localSize={14} /> : null}
            {last && lastShop ? (
              <>
                <Text style={{ marginTop: 12 }}>
                  <Text weight={700}>Your last order:</Text> {lastOrderLine(lastShop, last)}
                </Text>
                <Text size={14} muted>
                  As of {time(last.updatedAt)}
                </Text>
              </>
            ) : null}
          </Card>
        </Reveal>
      ) : null}
      <Panel style={{ padding: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Ordering and paying need the internet. We&apos;ll reconnect by ourselves.
        </Text>
      </Panel>
    </Screen>
  );
}

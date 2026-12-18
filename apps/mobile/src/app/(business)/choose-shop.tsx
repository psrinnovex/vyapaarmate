import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Redirect } from "expo-router";
import { isService } from "@shared/sync/model";
import { Button, Chip, Headline, Muted, Screen, ShopBoard, Skeleton, Slip, Text } from "@/ui";
import { isBusiness, useAccount, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { isToday, shopOrders } from "@/screens/business/live";
import { openCounter } from "@/screens/business/after-sign-in";

/**
 * BA03 Which counter? Someone on more than one team picks the shop here. For now an account runs
 * one business, so this shows it and continues.
 */
export default function ChooseShop() {
  const { loaded, account } = useAccount();
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(30_000);
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);
  const shopStatus = shopId ? world.shops[shopId]?.status : undefined;
  // Continue waits for the shop's review status, so a shop still with the team opens the waiting
  // screen; offline it gives up after 3 seconds and opens the counter, as the app's start does.
  useEffect(() => {
    if (!busy) return;
    const open = () => {
      if (opened.current) return;
      opened.current = true;
      void openCounter(shopStatus);
    };
    if (shopStatus) return open();
    const late = setTimeout(open, 3000);
    return () => clearTimeout(late);
  }, [busy, shopStatus]);
  if (loaded && !isBusiness(account)) return <Redirect href={routes.business.signIn} />;
  const shop = shopId ? world.shops[shopId] : undefined;
  const orders = shop ? shopOrders(world, shop.id) : [];
  const status = !shop
    ? ""
    : isService(shop.kind)
      ? `${orders.filter((o) => o.status !== "CANCELLED" && isToday(o.slot ?? o.createdAt, now)).length} bookings today`
      : shop.open
        ? `Open, ${orders.filter((o) => o.status === "NEW").length} waiting`
        : "Paused";
  const go = () => setBusy(true);

  return (
    <Screen
      dock={
        <Button size="lg" full busy={busy} onPress={go} testID="continue">
          Continue
        </Button>
      }
    >
      <Headline size={36} style={{ marginTop: 24 }}>
        Which counter?
      </Headline>
      <Muted size={16} style={{ marginTop: 8 }}>
        You work at 1 place. Switch any time from More.
      </Muted>
      {!ready || !shop ? (
        <Skeleton h={78} r={14} style={{ marginTop: 16 }} />
      ) : (
        <Slip onPress={go} accessibilityLabel={`${shop.name}, ${shop.area}, ${status}`} style={{ padding: 12, marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <ShopBoard shop={shop} size={13} style={{ maxWidth: "50%" }} />
          <View style={{ flex: 1 }}>
            <Text weight={600} numberOfLines={1}>
              {shop.area || shop.name}
            </Text>
            <Muted size={15} numberOfLines={1}>
              {status}
            </Muted>
          </View>
          <Chip tone={account?.role === "owner" ? "ink" : "plain"}>{account?.role === "owner" ? "Owner" : "Staff"}</Chip>
        </Slip>
      )}
      <Muted size={14} style={{ marginTop: 16 }}>
        Each shop&apos;s orders, money and customers stay separate
      </Muted>
    </Screen>
  );
}

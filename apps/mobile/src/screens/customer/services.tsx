import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { inr, plural } from "@shared/sync/format";
import type { Shop } from "@shared/sync/model";
import { Button, Card, color, Icon, Num, Panel, Screen, Seg, Skeleton, Text, toast } from "@/ui";
import { refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { categoriesOf, itemByKey, itemsOf, openLine } from "./data";
import { useShop } from "./hooks";
import { OpenChip, ShopIntro } from "./shop-card";
import { Choices, TitleBar } from "./kit";
import { getShopState, setCart, startCart, useShopState } from "./store";

function toggleService(shop: Shop, itemId: string, multiple: boolean) {
  const { cart } = getShopState();
  const mine = cart.shopId === shop.id;
  if (!mine && cart.lines.length) toast(`Started a new booking at ${shop.name}`, { tone: "info" });
  const lines = mine ? cart.lines : [];
  const has = lines.some((l) => l.itemId === itemId);
  const next = multiple ? (has ? lines.filter((l) => l.itemId !== itemId) : [...lines, { itemId, qty: 1 }]) : [{ itemId, qty: 1 }];
  if (mine) setCart({ lines: next, type: "SERVICE_AT_LOCATION", slot: null });
  else startCart(shop.id, next, { type: "SERVICE_AT_LOCATION" });
}

/**
 * C03 Services: a salon's services (one or more, by type) or a clinic's consultations (one), then
 * "Choose a time" (C04). `preselect` ticks a service named in the link.
 */
export function Services({ slug, preselect }: { slug: string; preselect?: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const now = useClock(60_000);
  const cats = useMemo(() => (shop ? categoriesOf(world, shop.id) : []), [world, shop]);
  const [tab, setTab] = useState(0);
  const shopId = shop?.id;

  useEffect(() => {
    if (!ready || !loaded || !shop || !preselect) return;
    const item = itemByKey(world, shop.id, preselect);
    if (item && !(getShopState().cart.shopId === shop.id && getShopState().cart.lines.length)) toggleService(shop, item.id, true);
    // Only when the screen opens with a service in its link.
  }, [ready, loaded, shopId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <View style={{ gap: 12 }}>
          <Skeleton h={30} w={200} />
          <Skeleton h={16} w={260} />
          <Skeleton h={64} />
          <Skeleton h={64} />
          <Skeleton h={64} />
        </View>
      </Screen>
    );
  }
  const clinic = shop.kind === "clinic";
  const chosen = cart.shopId === shop.id ? cart.lines.map((l) => l.itemId) : [];
  const open = openLine(shop, now);
  const items = clinic ? itemsOf(world, shop.id) : itemsOf(world, shop.id, cats[tab]?.id);
  const options = items.map((i) => ({
    value: i.id,
    title: i.name,
    sub: clinic ? `About ${i.minutes ?? 15} min, fee ${inr(i.price)}${i.description ? `, ${i.description}` : ""}` : `${i.minutes ?? 30} min, ${inr(i.price)}${!i.available ? ", not available today" : ""}`,
    disabled: !i.available,
  }));
  const picked = chosen.map((id) => world.items[id]).filter(Boolean);
  const total = picked.reduce((s, i) => s + i.price, 0);
  const minutes = picked.reduce((s, i) => s + (i.minutes ?? 15), 0);
  const label = clinic ? "Choose doctor and time" : "Choose a time";

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <>
          {!clinic && (
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }} accessibilityLiveRegion="polite">
              <Text size={15}>{picked.length ? `${plural(picked.length, "service")}, ${minutes} min` : "Pick a service"}</Text>
              <Num size={20}>{inr(total)}</Num>
            </View>
          )}
          <Button size="lg" full disabled={!picked.length} onPress={() => router.push(routes.customer.book(slug))}>
            {label}
          </Button>
        </>
      }
    >
      <TitleBar />
      <ShopIntro shop={shop} />
      <View style={{ flexDirection: "row", marginTop: 12 }}>
        <OpenChip shop={shop} open={open} />
      </View>
      <Text weight={700} accessibilityRole="header" style={{ marginTop: 24 }}>
        {clinic ? "Choose a consultation" : "Pick one or more services"}
      </Text>
      {!clinic && cats.length > 1 && <Seg label="Service type" items={cats.map((c) => c.name)} index={tab} onChange={setTab} style={{ marginTop: 12 }} />}
      <Choices label={clinic ? "Consultation" : "Services"} multiple={!clinic} options={options} value={chosen} onChange={(id) => toggleService(shop, id, !clinic)} style={{ marginTop: 12 }} />
      {clinic && (
        <>
          <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 20, flexDirection: "row", gap: 12 }}>
            <Icon name="shield" size={18} style={{ marginTop: 2 }} />
            <Text size={14} lh={1.5} style={{ flex: 1 }}>
              We don&apos;t ask about symptoms or health details here. Tell the doctor in person.
            </Text>
          </Panel>
          <Card style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
            <Text size={14} lh={1.5}>
              Fees are set by the clinic. Pay at the clinic, or by UPI straight to the clinic. No booking charge.
            </Text>
          </Card>
        </>
      )}
      {!open.open && (
        <Panel style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.alertBg }}>
          <Text size={14} color={color.alert}>
            {shop.name} is closed right now ({shop.hours}). You can still book a time.
          </Text>
        </Panel>
      )}
    </Screen>
  );
}

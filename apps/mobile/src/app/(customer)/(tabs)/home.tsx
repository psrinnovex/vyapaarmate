import { useCallback, useMemo, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { inr } from "@shared/sync/format";
import type { Order, Shop, World } from "@shared/sync/model";
import { Arrive, Button, Card, Clay, color, Flash, Headline, Icon, LiveDot, Night, Num, Panel, Screen, Skeleton, Text, type ClayName } from "@/ui";
import { prefs, refresh, SYNC_MODE, useAccount, useClock, useFollow, useHere, useSnapshot } from "@/sync";
import { distanceKm, MAX_REACH_KM, withinReach, type LatLng } from "@shared/geo";
import { routes } from "@/routes";
import { isActive, linesText, liveWords, ordersOf } from "@/screens/customer/words";
import { cardColumns, CARD_GAP } from "@shared/shop-card";
import { cardStatus, ShopPhotoCard } from "@/screens/customer/shop-card";

const NEEDS: { label: string; clay: ClayName; kind: string }[] = [
  { label: "Tiffins", clay: "steaming_bowl", kind: "tiffin" },
  { label: "Bakery", clay: "shortcake", kind: "bakery" },
  { label: "Kirana", clay: "shopping_cart", kind: "kirana" },
  { label: "Salons", clay: "barber_pole", kind: "salon" },
  { label: "Clinics", clay: "stethoscope", kind: "clinic" },
  { label: "Tea", clay: "hot_beverage", kind: "tea" },
];

/** Shops in rows of `n`; a short last row keeps each card's width. */
function rowsOf<T>(list: T[], n: number) {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += n) rows.push(list.slice(i, i + n));
  return rows;
}

/**
 * CA06 Home (customer): the area as the title, search, the live order card, what you need, your
 * regular shops (photo cards to swipe through, as many to a row as the screen and text size allow) and order again. Real data: the shops directory and this customer's
 * orders, live.
 */
export default function Home() {
  const { account } = useAccount();
  const snap = useSnapshot();
  const followed = useFollow({ directory: true, mine: true });
  const ready = snap.ready && followed;
  const [area, setArea] = useState<string | null>(null);
  // Read on every visit: CA04 changes the area while Home stays mounted under the tabs.
  useFocusEffect(
    useCallback(() => {
      void prefs.get("area").then(setArea);
    }, []),
  );

  const here = useHere();
  const now = useClock(60_000);
  // Cards per row follow the list's width and the person's text size (one, two or three).
  const { fontScale } = useWindowDimensions();
  const [listWidth, setListWidth] = useState(0);
  const cols = cardColumns(listWidth, fontScale);
  const data = useMemo(() => homeData(snap.world, account?.phone ?? null, account?.id ?? null, here ?? null), [snap.world, account?.phone, account?.id, here]);
  const place = area ?? (data.latestShop ? `${data.latestShop.area}, ${data.latestShop.city}` : null);

  return (
    <Screen pad={[52, 18, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Headline size={28} numberOfLines={2}>
            {place ?? "Shops near you"}
          </Headline>
          <Pressable onPress={() => router.push(routes.customer.location)} accessibilityRole="button" accessibilityLabel={place ? `Area: ${place}. Change it` : "Choose your area"} style={{ flexDirection: "row", gap: 4, alignItems: "center", marginTop: 4 }}>
            <Icon name="pin" size={16} color={color.smoke} />
            <Text size={14} muted numberOfLines={1}>
              {place ? "Change area" : "Choose your area"}
            </Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => router.push(routes.customer.notifications)}
          accessibilityRole="button"
          accessibilityLabel={data.live ? "Notifications, new" : "Notifications"}
          style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 12, backgroundColor: color.counter, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
        >
          <Icon name="bell" size={24} color={color.ink} />
          {data.live && <View style={{ position: "absolute", right: 8, top: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: color.alert, borderWidth: 2, borderColor: color.counter }} />}
        </Pressable>
      </View>

      <Pressable
        onPress={() => router.push(routes.customer.search())}
        accessibilityRole="search"
        accessibilityLabel="Search shops or dishes"
        style={{ marginTop: 14, height: 48, borderRadius: 6, backgroundColor: color.counter, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 }}
      >
        <Icon name="search" size={20} color={color.smoke} />
        <Text muted>Search shops or dishes</Text>
      </Pressable>

      {data.live && data.liveShop && <LiveOrder order={data.live} shop={data.liveShop} />}

      <Headline size={20} style={{ marginTop: 20 }}>
        What do you need?
      </Headline>
      <View style={{ gap: 8, marginTop: 10 }}>
        {[NEEDS.slice(0, 3), NEEDS.slice(3)].map((row, r) => (
          <View key={r} style={{ flexDirection: "row", gap: 8 }}>
            {row.map((need) => (
              <Panel key={need.kind} onPress={() => router.push(routes.customer.search(need.kind))} accessibilityLabel={need.label} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10, paddingHorizontal: 8, paddingBottom: 8 }}>
                <Clay name={need.clay} size={38} />
                <Text size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {need.label}
                </Text>
              </Panel>
            ))}
          </View>
        ))}
      </View>

      <Headline size={20} style={{ marginTop: 20 }}>
        {data.anyOrders ? "Your regular shops" : "Shops near you"}
      </Headline>
      {ready && !data.regular.length && (
        <Panel onPress={() => router.push(routes.customer.location)} accessibilityLabel={here ? "No shops reach this area yet. Change area" : "Choose your area to see shops near you"} style={{ marginTop: 10, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text size={14} lh={1.5}>
            {here ? `No shops on VyapaarMate reach ${here.label} yet. Each shop serves customers within ${MAX_REACH_KM} km or less. A shop's QR opens from anywhere.` : "Choose your area, or allow location, to see the shops that reach you"}
          </Text>
        </Panel>
      )}
      <View onLayout={(e) => setListWidth(Math.round(e.nativeEvent.layout.width))} style={{ gap: CARD_GAP, marginTop: 10 }}>
        {ready
          ? rowsOf(data.regular, cols).map((row, r) => (
              <View key={row[0].id} style={{ flexDirection: "row", gap: CARD_GAP }}>
                {row.map((shop, i) => (
                  <ShopPhotoCard key={shop.id} shop={shop} km={here && shop.geo ? distanceKm(shop.geo, here) : null} status={cardStatus(snap.world, shop, now)} first={r === 0 && i === 0} />
                ))}
                {Array.from({ length: cols - row.length }, (_, i) => (
                  <View key={`gap-${i}`} style={{ flex: 1 }} />
                ))}
              </View>
            ))
          : (
              <View style={{ flexDirection: "row", gap: CARD_GAP }}>
                {Array.from({ length: cols }, (_, i) => (
                  <View key={i} style={{ flex: 1 }}>
                    <Skeleton h={232} r={14} />
                  </View>
                ))}
              </View>
            )}
      </View>

      {data.again && data.againShop && (
        <>
          <Headline size={20} style={{ marginTop: 20 }}>
            Order again
          </Headline>
          <Card style={{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Clay name="curry_rice" size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={15} weight={600} lh={1.5} numberOfLines={1}>
                {data.againShop.name}
              </Text>
              <Text size={13} muted lh={1.5} numberOfLines={2}>
                {linesText(data.again.lines)},{" "}
                <Num size={15} color={color.ink}>
                  {inr(data.again.total)}
                </Num>
              </Text>
            </View>
            <Button tone="out" size="sm" onPress={() => router.push(routes.customer.cart(data.again!.id))}>
              Reorder
            </Button>
          </Card>
        </>
      )}
    </Screen>
  );
}

function homeData(world: World, phone: string | null, account: string | null, here: LatLng | null) {
  const mine = ordersOf(world, phone, account);
  const live = mine.find(isActive) ?? null;
  const again = mine.find((o) => o.status === "DELIVERED") ?? null;
  const counts = new Map<string, number>();
  for (const o of mine) counts.set(o.shopId, (counts.get(o.shopId) ?? 0) + 1);
  // Shops this customer already orders from, wherever they are, then the ones whose reach covers
  // them (docs/reach.md), nearest first. Sample mode without a place shows every sample shop.
  const listed = Object.values(world.shops).filter((s) => s.status === "APPROVED" && (counts.has(s.id) || (here ? withinReach(s, here) : SYNC_MODE !== "remote")));
  const away = (s: Shop) => (here && s.geo ? distanceKm(s.geo, here) : 99);
  const regular = [...listed].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || away(a) - away(b) || a.createdAt - b.createdAt).slice(0, 8);
  return {
    live,
    liveShop: live ? (world.shops[live.shopId] ?? null) : null,
    again,
    againShop: again ? (world.shops[again.shopId] ?? null) : null,
    latestShop: mine[0] ? (world.shops[mine[0].shopId] ?? null) : null,
    regular,
    anyOrders: counts.size > 0,
  };
}

/** The night card for the order in progress: its state words in green, the token, and a live dot. */
function LiveOrder({ order, shop }: { order: Order; shop: Shop }) {
  const words = liveWords(shop, order);
  return (
    <Arrive style={{ marginTop: 14 }}>
      <Night onPress={() => router.push(routes.customer.track(order.publicToken))} accessibilityLabel={`${shop.name}, token ${order.token}: ${words.big}. ${words.line}`} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 }}>
        <Clay name="bellhop_bell" size={52} />
        <Flash id={order.id} style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <LiveDot />
            <Text size={13} muted numberOfLines={1}>
              {shop.name}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 2, gap: 8 }}>
            <Headline size={22} color={color.signal} style={{ flexShrink: 1 }} numberOfLines={1}>
              {words.big}
            </Headline>
            <Num size={22} lh={1.5}>
              #{order.token}
            </Num>
          </View>
          {words.line ? (
            <Text size={13} lh={1.5} style={{ marginTop: 2 }} numberOfLines={1}>
              {words.line}
            </Text>
          ) : null}
        </Flash>
      </Night>
    </Arrive>
  );
}

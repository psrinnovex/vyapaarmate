import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService, type Order, type Shop, type World } from "@shared/sync/model";
import { Arrive, Button, Clay, color, Flash, Headline, Icon, LiveDot, Night, Num, Panel, Screen, Text } from "@/ui";
import { prefs, refresh, SYNC_MODE, useAccount, useClock, useFollow, useHere, usePlatform, useSnapshot } from "@/sync";
import { openIn, type Served } from "@shared/cities";
import { distanceKm, MAX_REACH_KM, withinReach, type LatLng } from "@shared/geo";
import { routes } from "@/routes";
import { isActive, linesText, liveWords, ordersOf } from "@/screens/customer/words";
import { CardGrid, cardStatus, OrderCard, ShopPhotoCard } from "@/screens/customer/shop-card";
import { NeedTiles } from "@/screens/customer/kit";
import { FestivalCard } from "@/screens/customer/festival";
import { SoonHere } from "@/screens/customer/soon";
import { HomeIconOffer } from "@/screens/home-icon";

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
  const { served } = usePlatform();
  const data = useMemo(() => homeData(snap.world, account?.phone ?? null, account?.id ?? null, here ?? null, served), [snap.world, account?.phone, account?.id, here, served]);
  const place = area ?? (data.latestShop ? `${data.latestShop.area}, ${data.latestShop.city}` : null);

  return (
    <Screen pad={[52, 16, 0]} onRefresh={refresh}>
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
      {!data.soon && <FestivalCard shops={data.near} now={now} />}
      <HomeIconOffer />

      {here && data.soon ? (
        <SoonHere here={here} />
      ) : (
        <>
          <Headline size={20} style={{ marginTop: 20 }}>
            What do you need?
          </Headline>
          <NeedTiles onPick={(need) => router.push(routes.customer.search(need.kind, need.q))} style={{ marginTop: 10 }} />
        </>
      )}

      {(!data.soon || data.anyOrders) && (
        <Headline size={20} style={{ marginTop: 20 }}>
          {data.anyOrders ? "Your regular shops" : "Shops near you"}
        </Headline>
      )}
      {ready && !data.soon && !data.regular.length && (
        <Panel onPress={() => router.push(routes.customer.location)} accessibilityLabel={here ? "No shops reach this area yet. Change area" : "Choose your area to see shops near you"} style={{ marginTop: 10, paddingVertical: 12, paddingHorizontal: 14 }}>
          <Text size={14} lh={1.5}>
            {here ? `No shops on VyapaarMate reach ${here.label} yet. Each shop serves customers within ${MAX_REACH_KM} km or less. A shop's QR opens from anywhere.` : "Choose your area, or allow location, to see the shops that reach you"}
          </Text>
        </Panel>
      )}
      <CardGrid
        items={data.regular}
        loading={!ready && !data.soon}
        style={{ marginTop: 10 }}
        render={(shop, i) => <ShopPhotoCard shop={shop} km={here && shop.geo ? distanceKm(shop.geo, here) : null} status={cardStatus(snap.world, shop, now)} first={i === 0} />}
      />

      {data.again && data.againShop && (
        <>
          <Headline size={20} style={{ marginTop: 20 }}>
            Order again
          </Headline>
          <View style={{ marginTop: 10 }}>
            <OrderCard
              shop={data.againShop}
              onPress={() => router.push(isService(data.againShop!.kind) ? routes.customer.booking(data.again!.publicToken) : routes.customer.track(data.again!.publicToken))}
              label={`${data.againShop.name}, ${linesText(data.again.lines)}, ${inr(data.again.total)}`}
              line={linesText(data.again.lines)}
              total={data.again.total}
              action={
                isService(data.againShop.kind) ? (
                  <Button tone="out" size="sm" onPress={() => router.push(routes.customer.book(data.againShop!.slug))}>
                    Book again
                  </Button>
                ) : (
                  <Button tone="out" size="sm" onPress={() => router.push(routes.customer.cart(data.again!.id))}>
                    Reorder
                  </Button>
                )
              }
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function homeData(world: World, phone: string | null, account: string | null, here: LatLng | null, served: Served) {
  const mine = ordersOf(world, phone, account);
  const live = mine.find(isActive) ?? null;
  const again = mine.find((o) => o.status === "DELIVERED") ?? null;
  const counts = new Map<string, number>();
  for (const o of mine) counts.set(o.shopId, (counts.get(o.shopId) ?? 0) + 1);
  // Shops this customer already orders from, wherever they are, then the ones whose reach covers
  // them (docs/reach.md), nearest first. Sample mode without a place shows every sample shop.
  // Shops are found where VyapaarMate is open; the ones they already order from stay either way.
  const found = (s: Shop) => !!here && withinReach(s, here) && (SYNC_MODE !== "remote" || openIn(served, s.geo));
  const listed = Object.values(world.shops).filter((s) => s.status === "APPROVED" && (counts.has(s.id) || (here ? found(s) : SYNC_MODE !== "remote")));
  const away = (s: Shop) => (here && s.geo ? distanceKm(s.geo, here) : 99);
  const near = Object.values(world.shops).filter((s) => s.status === "APPROVED" && found(s));
  const regular = [...listed].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || away(a) - away(b) || a.createdAt - b.createdAt).slice(0, 8);
  return {
    live,
    liveShop: live ? (world.shops[live.shopId] ?? null) : null,
    again,
    againShop: again ? (world.shops[again.shopId] ?? null) : null,
    latestShop: mine[0] ? (world.shops[mine[0].shopId] ?? null) : null,
    regular,
    near,
    /** Not open here yet, and no shop of an open city reaches this far. */
    soon: SYNC_MODE === "remote" && !!here && !near.length && !openIn(served, here),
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

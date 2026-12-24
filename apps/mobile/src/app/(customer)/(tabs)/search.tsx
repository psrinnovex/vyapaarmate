import { useEffect, useMemo, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isService, onMenu, type Item, type Shop, type ShopKind } from "@shared/sync/model";
import { ChipFilter, Field, Icon, IconButton, Panel, Screen, Seg, Text } from "@/ui";
import { prefs, refresh, SYNC_MODE, useClock, useFollow, useHere, usePlatform, useSnapshot } from "@/sync";
import { openIn } from "@shared/cities";
import { distanceKm, withinReach } from "@shared/geo";
import { routes } from "@/routes";
import { itemSlug, kindWord } from "@/screens/customer/data";
import { CardGrid, cardStatus, DishCard, ShopPhotoCard } from "@/screens/customer/shop-card";
import { NeedTiles } from "@/screens/customer/kit";
import { SoonHere } from "@/screens/customer/soon";

const KINDS: { label: string; kinds: ShopKind[]; key: string }[] = [
  { label: "All", kinds: [], key: "" },
  { label: "Tiffins", kinds: ["tiffin", "kitchen"], key: "tiffin" },
  { label: "Bakery", kinds: ["bakery"], key: "bakery" },
  { label: "Kirana", kinds: ["kirana"], key: "kirana" },
  { label: "Salons", kinds: ["salon"], key: "salon" },
  { label: "Clinics", kinds: ["clinic"], key: "clinic" },
];

/** Shops in the customer's saved area first, then open ones, then by name. */
function rank(shops: Shop[], area: string | null) {
  const here = (s: Shop) => (area ? area.toLowerCase().includes(s.area.toLowerCase()) || area.toLowerCase().includes(s.city.toLowerCase()) : false);
  return [...shops].sort((a, b) => Number(here(b)) - Number(here(a)) || Number(b.open) - Number(a.open) || a.name.localeCompare(b.name));
}

/**
 * CA07 Search (tab): shops and dishes across the directory, by name, area or kind, all on Home's
 * cards. Shops in your area come first. A kind from Home ("Tiffins") opens with its chip on, and
 * words from Home ("tea") open the dishes.
 */
export default function Search() {
  const params = useLocalSearchParams<{ kind?: string; q?: string }>();
  const snap = useSnapshot();
  const now = useClock(60_000);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  const [kind, setKind] = useState(0);
  const [area, setArea] = useState<string | null>(null);
  const field = useRef<TextInput>(null);
  // Only the shops whose reach covers this customer (docs/reach.md); sample mode without a place shows all.
  const here = useHere();
  const { served } = usePlatform();
  const listed = useMemo(
    () =>
      Object.values(snap.world.shops)
        .filter((s) => s.status === "APPROVED" && (here ? withinReach(s, here) && (SYNC_MODE !== "remote" || openIn(served, s.geo)) : SYNC_MODE !== "remote"))
        .sort((a, b) => (here && a.geo && b.geo ? distanceKm(a.geo, here) - distanceKm(b.geo, here) : 0)),
    [snap.world.shops, here, served],
  );
  const directory = useFollow({ directory: true });
  // Dishes need the menus: the first 20 shops of the directory.
  const menus = useFollow(listed.length ? { shops: listed.slice(0, 20).map((s) => s.id) } : null);
  const ready = snap.ready && directory;

  useEffect(() => {
    void prefs.get("area").then(setArea);
  }, []);
  // A kind from Home ("Tiffins") turns its chip on, and words ("tea") search the dishes, each time they arrive.
  const [seenKind, setSeenKind] = useState<string | undefined>(undefined);
  if (params.kind !== seenKind) {
    setSeenKind(params.kind);
    const i = KINDS.findIndex((k) => k.key && k.key === params.kind);
    if (i > 0) {
      setKind(i);
      setTab(1);
    }
  }
  const [seenQ, setSeenQ] = useState<string | undefined>(undefined);
  if (params.q !== seenQ) {
    setSeenQ(params.q);
    if (params.q) {
      setQuery(params.q);
      setKind(0);
      setTab(0);
    }
  }

  const q = query.trim().toLowerCase();
  const kinds = KINDS[kind].kinds;
  const shops = useMemo(
    () =>
      rank(
        listed.filter((s) => (!kinds.length || kinds.includes(s.kind)) && (!q || [s.name, s.local, s.area, s.city, kindWord[s.kind]].some((t) => t.toLowerCase().includes(q)))),
        area,
      ),
    [listed, kinds, q, area],
  );
  const dishes = useMemo(() => {
    if (!q) return [] as { item: Item; shop: Shop }[];
    const order = new Map(rank(listed, area).map((s, i) => [s.id, i]));
    return Object.values(snap.world.items)
      .map((item) => ({ item, shop: snap.world.shops[item.shopId] }))
      .filter(({ item, shop }) => shop && order.has(shop.id) && onMenu(item) && (!kinds.length || kinds.includes(shop.kind)) && item.name.toLowerCase().includes(q))
      .sort((a, b) => Number(b.item.available) - Number(a.item.available) || (order.get(a.shop.id) ?? 0) - (order.get(b.shop.id) ?? 0) || a.item.price - b.item.price)
      .slice(0, 60);
  }, [snap.world.items, snap.world.shops, listed, kinds, q, area]);

  // Shops and dishes show as Home's cards: photos to swipe, the logo, the name, how far, whether open.
  const km = (shop: Shop) => (here && shop.geo ? distanceKm(shop.geo, here) : null);
  const card = (shop: Shop, i: number) => <ShopPhotoCard shop={shop} km={km(shop)} status={cardStatus(snap.world, shop, now)} first={i === 0} />;
  const openDish = (item: Item, shop: Shop) => router.push(isService(shop.kind) ? routes.customer.shop(shop.slug) : routes.customer.item(shop.slug, itemSlug(item)));
  const dishCard = ({ item, shop }: { item: Item; shop: Shop }, i: number) => <DishCard item={item} shop={shop} km={km(shop)} first={i === 0} onPress={() => openDish(item, shop)} />;
  const areaName = area?.split(",")[0]?.trim();
  // No area chosen yet, or no shop reaches it: said the same for dishes, shops and browsing.
  const nobody = (
    <Panel onPress={() => router.push(routes.customer.location)} style={{ paddingVertical: 16, paddingHorizontal: 16 }}>
      <Text size={15} lh={1.5}>
        {here ? `No shops on VyapaarMate reach ${here.label} yet. Tap to change area.` : "Choose your area first to see the shops near you"}
      </Text>
    </Panel>
  );

  // Not open here yet, and no shop of an open city reaches this far.
  if (SYNC_MODE === "remote" && here && !listed.length && !openIn(served, here))
    return (
      <Screen pad={[52, 16, 0]} onRefresh={refresh}>
        <SoonHere here={here} />
      </Screen>
    );

  return (
    <Screen pad={[52, 16, 0]} onRefresh={refresh}>
      <Field
        ref={field}
        value={query}
        onChangeText={setQuery}
        placeholder="Search"
        accessibilityLabel="Search shops and dishes"
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        pre={<Icon name="search" size={20} />}
        post={query ? <IconButton name="close" label="Clear the search" size={18} onPress={() => setQuery("")} style={{ marginRight: -12 }} /> : undefined}
      />
      {q ? <Seg label="Show" items={[`Dishes ${dishes.length}`, `Shops ${shops.length}`]} index={tab} onChange={setTab} style={{ marginTop: 16 }} /> : null}
      <ChipFilter label="Kind of shop" items={KINDS.map((k) => ({ label: k.label }))} index={kind} onChange={setKind} style={{ marginTop: 12 }} />

      {!ready ? (
        <CardGrid items={[]} render={() => null} loading style={{ marginTop: 16 }} />
      ) : !listed.length && (q || kind > 0) ? (
        <View style={{ marginTop: 16 }}>{nobody}</View>
      ) : q && tab === 0 ? (
        <>
          <Text weight={700} style={{ marginTop: 16 }}>
            {areaName ? `Near ${areaName}` : "Dishes"}
          </Text>
          {!menus && !dishes.length ? (
            <CardGrid items={[]} render={() => null} loading style={{ marginTop: 8 }} />
          ) : !dishes.length ? (
            <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 8 }}>
              <Text size={15}>No dishes match “{query.trim()}”. Try another name, or look at shops.</Text>
            </Panel>
          ) : (
            <CardGrid items={dishes.map((d) => ({ ...d, id: d.item.id }))} render={dishCard} style={{ marginTop: 8 }} />
          )}
        </>
      ) : q || kind > 0 ? (
        <View style={{ marginTop: 16 }}>
          {!shops.length ? (
            <Panel style={{ paddingVertical: 16, paddingHorizontal: 16 }}>
              <Text size={15} lh={1.5}>
                No shops match. Try another name.
              </Text>
            </Panel>
          ) : (
            <CardGrid items={shops} render={card} />
          )}
        </View>
      ) : (
        <>
          <Text weight={700} style={{ marginTop: 16 }}>
            Browse
          </Text>
          <NeedTiles
            onPick={(need) => {
              if (need.q) {
                setQuery(need.q);
                setTab(0);
              } else setKind(Math.max(0, KINDS.findIndex((k) => k.key === need.kind)));
            }}
            style={{ marginTop: 8 }}
          />
          <Text weight={700} style={{ marginTop: 20 }}>
            {areaName ? `Shops near ${areaName}` : "Shops"}
          </Text>
          <View style={{ marginTop: 8 }}>{listed.length ? <CardGrid items={shops.slice(0, 8)} render={card} /> : nobody}</View>
        </>
      )}
    </Screen>
  );
}

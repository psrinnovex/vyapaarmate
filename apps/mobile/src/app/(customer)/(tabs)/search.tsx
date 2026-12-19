import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { isService, onMenu, type Item, type Shop, type ShopKind, type World } from "@shared/sync/model";
import { ChipFilter, Clay, color, Field, Flash, FoodMark, Icon, IconButton, Num, Panel, Photo, Screen, Seg, ShopBoard, Skeleton, Text, type ClayName } from "@/ui";
import { prefs, refresh, SYNC_MODE, useClock, useFollow, useHere, useSnapshot } from "@/sync";
import { distanceKm, withinReach } from "@shared/geo";
import { routes } from "@/routes";
import { itemSlug, kindWord, openLine, queueOf } from "@/screens/customer/data";

const KINDS: { label: string; kinds: ShopKind[]; key: string; clay: ClayName }[] = [
  { label: "All", kinds: [], key: "", clay: "convenience_store" },
  { label: "Tiffins", kinds: ["tiffin", "kitchen"], key: "tiffin", clay: "steaming_bowl" },
  { label: "Bakery", kinds: ["bakery"], key: "bakery", clay: "shortcake" },
  { label: "Kirana", kinds: ["kirana"], key: "kirana", clay: "shopping_cart" },
  { label: "Salons", kinds: ["salon"], key: "salon", clay: "barber_pole" },
  { label: "Clinics", kinds: ["clinic"], key: "clinic", clay: "stethoscope" },
];

/** Shops in the customer's saved area first, then open ones, then by name. */
function rank(shops: Shop[], area: string | null) {
  const here = (s: Shop) => (area ? area.toLowerCase().includes(s.area.toLowerCase()) || area.toLowerCase().includes(s.city.toLowerCase()) : false);
  return [...shops].sort((a, b) => Number(here(b)) - Number(here(a)) || Number(b.open) - Number(a.open) || a.name.localeCompare(b.name));
}

function statusLine(world: World, shop: Shop, now: number) {
  const open = openLine(shop, now);
  if (!open.open) return { ok: false, text: open.text };
  if (shop.kind === "clinic") return { ok: true, text: `Queue open, ${queueOf(world, shop.id, now).waiting.length} waiting` };
  if (shop.kind === "salon") return { ok: true, text: "Open, taking bookings" };
  return { ok: true, text: `Open, ${shop.kind === "kirana" ? "packs" : "ready"} in ${shop.prepMinutes} min` };
}

/**
 * CA07 Search (tab): shops and dishes across the directory, by name, area or kind. Shops in your
 * area come first. A kind from Home ("Tiffins") opens with its chip on.
 */
export default function Search() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const snap = useSnapshot();
  const now = useClock(60_000);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  const [kind, setKind] = useState(0);
  const [area, setArea] = useState<string | null>(null);
  const field = useRef<TextInput>(null);
  // Only the shops whose reach covers this customer (docs/reach.md); sample mode without a place shows all.
  const here = useHere();
  const listed = useMemo(
    () =>
      Object.values(snap.world.shops)
        .filter((s) => s.status === "APPROVED" && (here ? withinReach(s, here) : SYNC_MODE !== "remote"))
        .sort((a, b) => (here && a.geo && b.geo ? distanceKm(a.geo, here) - distanceKm(b.geo, here) : 0)),
    [snap.world.shops, here],
  );
  const directory = useFollow({ directory: true });
  // Dishes need the menus: the first 20 shops of the directory.
  const menus = useFollow(listed.length ? { shops: listed.slice(0, 20).map((s) => s.id) } : null);
  const ready = snap.ready && directory;

  useEffect(() => {
    void prefs.get("area").then(setArea);
  }, []);
  // A kind from Home ("Tiffins") turns its chip on each time it arrives.
  const [seenKind, setSeenKind] = useState<string | undefined>(undefined);
  if (params.kind !== seenKind) {
    setSeenKind(params.kind);
    const i = KINDS.findIndex((k) => k.key && k.key === params.kind);
    if (i > 0) {
      setKind(i);
      setTab(1);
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

  const openDish = (item: Item, shop: Shop) => router.push(isService(shop.kind) ? routes.customer.shop(shop.slug) : routes.customer.item(shop.slug, itemSlug(item)));
  const areaName = area?.split(",")[0]?.trim();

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
        <View style={{ gap: 12, marginTop: 16 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h={64} />
          ))}
        </View>
      ) : q && tab === 0 ? (
        <>
          <Text weight={700} style={{ marginTop: 16 }}>
            {areaName ? `Near ${areaName}` : "Dishes"}
          </Text>
          {!menus && !dishes.length ? (
            <Skeleton h={64} style={{ marginTop: 8 }} />
          ) : !dishes.length ? (
            <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 8 }}>
              <Text size={15}>No dishes match “{query.trim()}”. Try another name, or look at shops.</Text>
            </Panel>
          ) : (
            <View style={{ marginTop: 4 }}>
              {dishes.map(({ item, shop }, i) => {
                const out = !item.available || item.stock === 0 || !shop.open;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="link"
                    accessibilityLabel={`${item.name}, ${inr(item.price)}, ${shop.name}${out ? ", not available now" : ""}`}
                    onPress={() => openDish(item, shop)}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      gap: 12,
                      alignItems: "center",
                      paddingVertical: 12,
                      borderBottomWidth: i === dishes.length - 1 ? 0 : 1,
                      borderBottomColor: color.rule,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                        {item.food ? <FoodMark food={item.food} /> : null}
                        <Text weight={700} muted={out} style={{ flexShrink: 1 }}>
                          {item.name}
                        </Text>
                      </View>
                      <Text size={14} muted lh={1.35} style={{ marginTop: 4 }}>
                        {shop.name}, {shop.area}
                        {out ? ", not available now" : !isService(shop.kind) ? `, ready in ${shop.prepMinutes} min` : ""}
                      </Text>
                    </View>
                    <Num size={18} color={out ? color.smoke : color.ink}>
                      {inr(item.price)}
                    </Num>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      ) : q || kind > 0 ? (
        <View style={{ gap: 12, marginTop: 16 }}>
          {!shops.length ? (
            <Panel onPress={listed.length ? undefined : () => router.push(routes.customer.location)} style={{ paddingVertical: 16, paddingHorizontal: 16 }}>
              <Text size={15} lh={1.5}>
                {listed.length ? "No shops match. Try another name." : here ? `No shops on VyapaarMate reach ${here.label} yet. Tap to change area.` : "Choose your area to see the shops that reach you."}
              </Text>
            </Panel>
          ) : (
            shops.map((shop) => <ShopCard key={shop.id} shop={shop} line={statusLine(snap.world, shop, now)} />)
          )}
        </View>
      ) : (
        <>
          <Text weight={700} style={{ marginTop: 16 }}>
            Browse
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            {KINDS.slice(1, 5).map((k) => (
              <Panel key={k.key} onPress={() => setKind(KINDS.indexOf(k))} accessibilityLabel={k.label} style={{ flex: 1, alignItems: "center", gap: 4, paddingTop: 8, paddingBottom: 8, paddingHorizontal: 4 }}>
                <Clay name={k.clay} size={40} />
                <Text size={13} weight={600}>
                  {k.label}
                </Text>
              </Panel>
            ))}
          </View>
          <Text weight={700} style={{ marginTop: 20 }}>
            {areaName ? `Shops near ${areaName}` : "Shops"}
          </Text>
          <View style={{ gap: 12, marginTop: 8 }}>
            {shops.slice(0, 8).map((shop) => (
              <ShopCard key={shop.id} shop={shop} line={statusLine(snap.world, shop, now)} />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

function ShopCard({ shop, line }: { shop: Shop; line: { ok: boolean; text: string } }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${shop.name}, ${kindWord[shop.kind]}, ${shop.area}. ${line.text}`}
      onPress={() => router.push(routes.customer.shop(shop.slug))}
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: 14, borderWidth: 1, borderColor: pressed ? color.ink : color.rule })}
    >
      <ShopBoard shop={shop} size={14} style={{ maxWidth: "50%" }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={14} weight={700}>
          {kindWord[shop.kind]}
        </Text>
        <Text size={14} muted numberOfLines={1}>
          {shop.area}, {shop.city}
        </Text>
        <Flash id={shop.id} style={{ alignSelf: "flex-start" }}>
          <Text size={14} weight={600} color={line.ok ? color.leaf : color.alert}>
            {line.text}
          </Text>
        </Flash>
      </View>
      {shop.cover || shop.logo ? <Photo value={(shop.cover || shop.logo) as string} alt="" ratio={1} radius={8} style={{ width: 64, height: 64 }} /> : null}
    </Pressable>
  );
}

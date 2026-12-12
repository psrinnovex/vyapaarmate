import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type TextInput } from "react-native";
import Animated, { FadeIn, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { inr, phone as fmtPhone, plural } from "@shared/sync/format";
import { isService, type Item, type Shop } from "@shared/sync/model";
import { Act, Button, Chip, color, motion, Field, Flash, FoodMark, haptic, Icon, IconButton, LiveDot, Num, Panel, Photo, Screen, ShopBoard, Skeleton, Text, toast } from "@/ui";
import { API_URL, refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { cartType, categoriesOf, itemSlug, itemsOf, openLine, quote, typesChip } from "@/screens/customer/data";
import { useShop } from "@/screens/customer/hooks";
import { useAdder } from "@/screens/customer/adder";
import { BarButton, Empty, goBack, Stepper } from "@/screens/customer/kit";
import { Services } from "@/screens/customer/services";
import { getShopState, setCart, setProfile, useShopState } from "@/screens/customer/store";
import { toggleSaved, useProfile } from "@/screens/customer/profile";

/**
 * C01 Shop (food and kirana): signboard, open state, offer, the menu by section with sticky
 * section tabs, add and steppers, sold out, seller details, and the cart bar. Salons and clinics
 * open C03 (their services) here instead. Real data: the shop's menu, live.
 */
export default function ShopRoute() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { shop, missing } = useShop(slug);
  if (missing) {
    return (
      <Screen back>
        <Empty title="This shop isn't here" text="The link may be old, or the shop has left VyapaarMate. Find it from Home or Search." clay="magnifying_glass_tilted_left" action="Go to Home" />
      </Screen>
    );
  }
  if (shop && isService(shop.kind)) return <Services slug={slug} />;
  return <ShopMenu slug={slug} />;
}

function ShopMenu({ slug }: { slug: string }) {
  const { ready, world, shop } = useShop(slug);
  const { cart, loaded } = useShopState();
  const { profile } = useProfile();
  const now = useClock(60_000);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [details, setDetails] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const searchRef = useRef<TextInput>(null);
  const offsets = useRef<Record<string, number>>({});
  const tabsY = useRef(0);
  const { add, sheet } = useAdder(shop);

  useEffect(() => {
    if (shop && loaded && getShopState().profile.lastShop !== shop.slug) setProfile({ lastShop: shop.slug });
  }, [shop, loaded]);

  const sections = useMemo(() => {
    if (!shop) return [];
    const q = query.trim().toLowerCase();
    return categoriesOf(world, shop.id)
      .map((c) => ({ c, items: itemsOf(world, shop.id, c.id).filter((i) => !q || i.name.toLowerCase().includes(q)) }))
      .filter((s) => s.items.length);
  }, [world, shop, query]);

  // Scroll-spy: the section under the sticky tabs is underlined.
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y + 60;
      let current: string | null = sections[0]?.c.id ?? null;
      for (const s of sections) if ((offsets.current[s.c.id] ?? Infinity) <= y) current = s.c.id;
      setActive((old) => (old === current ? old : current));
    },
    [sections],
  );

  const q = shop && cart.shopId === shop.id ? quote(world, shop, cart.lines, cartType(shop, cart.type), "") : null;
  const dock =
    q && q.count > 0 ? (
      <Animated.View entering={SlideInDown.duration(motion.t3)} exiting={SlideOutDown.duration(motion.t2)}>
        <BarButton
          onPress={() => router.push(routes.customer.cart())}
          accessibilityLabel={`${plural(q.count, "item")}, ${inr(q.subtotal)}. View cart`}
          left={
            <>
              {plural(q.count, "item")}, <Num size={19}>{inr(q.subtotal)}</Num>
            </>
          }
          right="View cart"
        />
      </Animated.View>
    ) : null;

  if (!shop) {
    return (
      <Screen pad={[48, 20, 0]}>
        <View style={{ gap: 12, marginTop: 44 }} accessibilityLabel="Loading the shop">
          <Skeleton h={64} w={240} r={10} />
          <Skeleton h={18} />
          <Skeleton h={28} w={260} />
          <Skeleton h={300} />
        </View>
      </Screen>
    );
  }

  const open = openLine(shop, now);
  const offer = Object.values(world.offers).find((o) => o.shopId === shop.id && o.active);
  const inCart = (id: string) => (cart.shopId === shop.id ? (cart.lines.find((l) => l.itemId === id)?.qty ?? 0) : 0);
  const saved = profile.saved.includes(shop.id);
  const shownTab = active ?? sections[0]?.c.id;
  const link = `${API_URL}/s/${shop.slug}`;

  const share = async () => {
    try {
      await Share.share({ title: shop.name, message: `${shop.name}, ${shop.area}: ${link}`, url: link });
    } catch {
      // The person closed the share sheet.
    }
  };

  const jump = (id: string) => {
    haptic.select();
    setActive(id);
    scroller.current?.scrollTo({ y: Math.max(0, (offsets.current[id] ?? 0) - 52), animated: true });
  };

  return (
    <Screen pad={[0, 0, 0]} scroll={false} dock={dock}>
      <ScrollView
        ref={scroller}
        stickyHeaderIndices={[1]}
        onScroll={onScroll}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh().finally(() => setRefreshing(false));
            }}
            tintColor={color.leaf}
            colors={[color.leaf]}
          />
        }
      >
        <View style={{ paddingTop: 48, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <IconButton name="back" label="Back" onPress={() => goBack()} style={{ marginLeft: -10 }} />
            <View style={{ flexDirection: "row", gap: 4 }}>
              <IconButton
                name="heart"
                label={saved ? "Remove from saved shops" : "Save this shop"}
                color={saved ? color.alert : color.ink}
                onPress={() => {
                  haptic.select();
                  toggleSaved(shop.id);
                  toast(saved ? `${shop.name} removed from saved shops` : `${shop.name} saved`, { tone: "ok" });
                }}
              />
              <IconButton name="share" label="Share shop" onPress={share} />
              <IconButton
                name="search"
                label={searching ? "Close the menu search" : "Search the menu"}
                onPress={() => {
                  if (searching) setQuery("");
                  else setTimeout(() => searchRef.current?.focus(), 60);
                  setSearching(!searching);
                }}
              />
            </View>
          </View>
          {shop.cover ? <Photo value={shop.cover} alt={`${shop.name}, from outside`} ratio={16 / 9} priority radius={16} style={{ marginTop: 8 }} /> : null}
          {shop.photos?.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={`More photos of ${shop.name}`} contentContainerStyle={{ gap: 8 }} style={{ marginTop: 8 }}>
              {shop.photos.map((p, i) => (
                <Photo key={p} value={p} alt={`${shop.name}, photo ${i + 2}`} ratio={1} radius={12} style={{ width: 112 }} />
              ))}
            </ScrollView>
          ) : null}
          <ShopBoard shop={shop} size={24} localSize={24} style={{ marginTop: shop.cover || shop.photos?.length ? 12 : 8, alignSelf: "flex-start" }} />
          <Text size={15} style={{ marginTop: 12 }}>
            {shop.tagline ? `${shop.tagline}. ` : ""}
            {shop.area}, {shop.city}.
          </Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <Flash id={shop.id} style={{ borderRadius: 999 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: open.open ? color.doneBg : color.alertBg }}>
                {open.open && <LiveDot size={8} />}
                <Text size={13} weight={600} lh={1} color={open.open ? color.done : color.alert}>
                  {open.text}
                </Text>
              </View>
            </Flash>
            <Chip icon="clock">Ready in about {shop.prepMinutes} min</Chip>
            <Chip>{typesChip(shop)}</Chip>
          </View>
          {offer && (
            <Panel style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <Text size={14} style={{ flex: 1 }}>
                <Text size={14} weight={700}>
                  {offer.code}
                </Text>
                : {offer.percent}% off orders of {inr(offer.minOrder)} or more
              </Text>
              {cart.shopId === shop.id && cart.offerCode === offer.code ? (
                <Chip tone="ok">Applied</Chip>
              ) : (
                <Text size={14}>
                  <Act
                    weight={600}
                    onPress={() => {
                      if (cart.shopId && cart.shopId !== shop.id && cart.lines.length) {
                        toast(`Your cart is for another shop. Add something from ${shop.name} first.`, { tone: "info" });
                        return;
                      }
                      setCart(cart.shopId === shop.id ? { offerCode: offer.code } : { shopId: shop.id, lines: [], offerCode: offer.code });
                      toast(`${offer.code} will apply in your cart`, { tone: "ok" });
                    }}
                  >
                    Apply
                  </Act>
                </Text>
              )}
            </Panel>
          )}
          {!open.open && ready && (
            <Panel style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.alertBg }}>
              <Text size={14} color={color.alert} accessibilityRole="alert">
                {shop.name} is not taking orders right now ({shop.hours}). You can still look at the menu.
              </Text>
            </Panel>
          )}
          {searching && (
            <Animated.View entering={FadeIn}>
              <Field
                ref={searchRef}
                value={query}
                onChangeText={setQuery}
                placeholder="Search the menu"
                accessibilityLabel="Search the menu"
                returnKeyType="search"
                autoCorrect={false}
                pre={<Icon name="search" size={20} color={color.smoke} style={{ marginRight: 8 }} />}
                post={query ? <IconButton name="close" label="Clear the search" size={18} onPress={() => setQuery("")} style={{ marginRight: -12 }} /> : undefined}
                style={{ marginTop: 16 }}
                boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
              />
            </Animated.View>
          )}
        </View>

        <View
          onLayout={(e: LayoutChangeEvent) => {
            tabsY.current = e.nativeEvent.layout.y;
          }}
          style={{ backgroundColor: color.paper, borderBottomWidth: 1, borderBottomColor: color.rule, paddingTop: 16 }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} accessibilityRole="tablist" accessibilityLabel="Menu sections">
            {sections.map((s, i) => {
              const on = shownTab === s.c.id;
              return (
                <Pressable
                  key={s.c.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => jump(s.c.id)}
                  style={{ paddingTop: 8, paddingBottom: 12, paddingHorizontal: i === 0 && on ? 4 : 10, borderBottomWidth: 3, borderBottomColor: on ? color.ink : "transparent" }}
                >
                  <Text weight={on ? 700 : 400} muted={!on}>
                    {s.c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {!sections.length && (
            <Text muted style={{ paddingVertical: 20 }}>
              {query ? `Nothing on the menu matches “${query}”` : "The menu is empty for now"}
            </Text>
          )}
          {sections.map((s) => (
            <View
              key={s.c.id}
              accessibilityLabel={s.c.name}
              onLayout={(e) => {
                offsets.current[s.c.id] = e.nativeEvent.layout.y + tabsY.current;
              }}
            >
              {s.items.map((item) => (
                <MenuRow
                  key={item.id}
                  item={item}
                  shop={shop}
                  qty={inCart(item.id)}
                  open={open.open}
                  onQty={(n) => add(item.id, n)}
                  onAdd={() => {
                    if (add(item.id, 1)) toast(`${item.name} added`, { tone: "ok", ms: 1600 });
                  }}
                />
              ))}
            </View>
          ))}
          <SellerDetails shop={shop} open={details} onToggle={() => setDetails(!details)} />
        </View>
      </ScrollView>
      {sheet}
    </Screen>
  );
}

function MenuRow({ item, shop, qty, open, onQty, onAdd }: { item: Item; shop: Shop; qty: number; open: boolean; onQty: (n: number) => void; onAdd: () => void }) {
  const out = !item.available || item.stock === 0;
  return (
    <Flash id={item.id}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.rule }}>
        {item.food ? <FoodMark food={item.food} /> : null}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${item.name}, ${inr(item.price)}${out ? ", sold out" : ""}`}
          onPress={() => router.push(routes.customer.item(shop.slug, itemSlug(item)))}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, opacity: pressed ? 0.6 : 1 })}
        >
          <Text weight={600} muted={out} style={out ? { textDecorationLine: "line-through" } : undefined}>
            {item.name}
          </Text>
          <Num size={17} color={out ? color.smoke : color.ink}>
            {inr(item.price)}
          </Num>
          {!out && item.stock !== null && item.stock <= 20 && (
            <Text size={13} muted>
              {item.stock} left today
            </Text>
          )}
        </Pressable>
        {item.photo ? <Photo value={item.photo} alt="" ratio={1} radius={12} style={{ width: 64, height: 64, opacity: out ? 0.5 : 1 }} /> : null}
        {out ? (
          <Text size={14} weight={600} color={color.alert}>
            Sold out
          </Text>
        ) : qty > 0 ? (
          <Stepper value={qty} name={item.name} max={item.stock ?? 50} onChange={onQty} />
        ) : (
          <Button tone="out" size="sm" disabled={!open} onPress={onAdd} accessibilityLabel={`Add ${item.name}`} style={{ minWidth: 76 }}>
            Add
          </Button>
        )}
      </View>
    </Flash>
  );
}

function SellerDetails({ shop, open, onToggle }: { shop: Shop; open: boolean; onToggle: () => void }) {
  const web = (path: string) => () => void WebBrowser.openBrowserAsync(`${API_URL}${path}`).catch(() => toast("That page didn't open. Try again.", { tone: "bad" }));
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 16, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text size={14} weight={700}>
            Seller details
          </Text>
          <Text size={14} muted>
            Legal name, address, GSTIN, {shop.fssai ? `FSSAI ${shop.fssai}, ` : ""}policies
          </Text>
        </View>
        <Text size={14}>{open ? "−" : "+"}</Text>
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn} style={{ gap: 4, paddingBottom: 16 }}>
          <Text size={14} weight={700}>
            {shop.legalName}
          </Text>
          <Text size={14}>{shop.address}</Text>
          {shop.gstin ? <Text size={14}>GSTIN {shop.gstin}</Text> : null}
          {shop.fssai ? <Text size={14}>FSSAI licence {shop.fssai}</Text> : null}
          <Text size={14}>
            Phone{" "}
            <Act onPress={() => void Linking.openURL(`tel:+91${shop.phone}`)} weight={600}>
              {fmtPhone(shop.phone)}
            </Act>
            , hours {shop.hours}
          </Text>
          <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap", marginTop: 4 }}>
            <Text size={14}>
              <Act onPress={web("/refunds")}>Refunds and cancellations</Act>
            </Text>
            <Text size={14}>
              <Act onPress={web("/terms")}>Terms</Act>
            </Text>
            <Text size={14}>
              <Act onPress={web(`/s/${shop.slug}/report`)}>Report this listing</Act>
            </Text>
          </View>
        </Animated.View>
      )}
    </>
  );
}

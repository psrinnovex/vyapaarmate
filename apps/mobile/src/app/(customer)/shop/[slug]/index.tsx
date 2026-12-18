import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type TextInput } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { inr, phone as fmtPhone, plural } from "@shared/sync/format";
import { isService, istDay, type Item, type Shop } from "@shared/sync/model";
import { offerWords, shownOffer } from "@shared/sync/offers";
import { cardPhotos } from "@shared/shop-card";
import { Act, Button, Chip, color, motion, Flash, FoodMark, haptic, Headline, IconButton, LiveDot, Num, Panel, Photo, Screen, Skeleton, Text, toast } from "@/ui";
import { API_URL, refresh, useClock } from "@/sync";
import { routes } from "@/routes";
import { cartType, categoriesOf, itemSlug, itemsOf, kindWord, openLine, quote, typesChip } from "@/screens/customer/data";
import { sectionAt, tabScrollX } from "@shared/menu-scroll";
import { PhotoPager, SCRIPT_FONT, ShopLogo } from "@/screens/customer/shop-card";
import { useShop } from "@/screens/customer/hooks";
import { useAdder } from "@/screens/customer/adder";
import { BarButton, Empty, goBack, Stepper } from "@/screens/customer/kit";
import { ShopSearchBar } from "@/screens/customer/shop-search";
import { Services } from "@/screens/customer/services";
import { getShopState, setCart, setProfile, useShopState } from "@/screens/customer/store";
import { toggleSaved, useProfile } from "@/screens/customer/profile";

/**
 * C01 Shop (food and kirana): a top bar that names the shop once its name scrolls away, photos to
 * swipe, the small logo with the name, open state, offer, then the menu under a heading for each
 * category, with sticky category tabs that jump to a section and follow the scroll; add and
 * steppers, sold out, seller details, and the cart bar. Salons and clinics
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
  const [named, setNamed] = useState(false);
  const [lifted, setLifted] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const strip = useRef<ScrollView>(null);
  const searchRef = useRef<TextInput>(null);
  // Where things sit in the page, measured as they lay out: the bottom of the name, the tabs' height,
  // the menu's top (the sticky tabs measure 0 inside their wrapper, so their top is the menu's less their height).
  const at = useRef({ y: 0, name: 0, tabsH: 0, list: 0, strip: 0 });
  const sectionY = useRef<Record<string, number>>({});
  const tabX = useRef<Record<string, { x: number; w: number }>>({});
  // After a tab is tapped, the page scrolls to this position before the scroll marks tabs again.
  const hold = useRef<number | null>(null);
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
  const tabbed = sections.length > 1;
  const shownTab = active && sections.some((s) => s.c.id === active) ? active : (sections[0]?.c.id ?? null);

  // The marked tab stays in view in the strip.
  useEffect(() => {
    const x = shownTab ? tabScrollX(tabX.current[shownTab], at.current.strip) : null;
    if (x !== null) strip.current?.scrollTo({ x, animated: true });
  }, [shownTab]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const y = contentOffset.y;
      const a = at.current;
      a.y = y;
      // The top bar names the shop once its name has scrolled away, and draws its line until the tabs meet it.
      const nextNamed = a.name > 0 && y > a.name;
      setNamed((old) => (old === nextNamed ? old : nextNamed));
      const nextLifted = y > 4 && !(tabbed && y >= a.list - a.tabsH - 1);
      setLifted((old) => (old === nextLifted ? old : nextLifted));
      const end = y + layoutMeasurement.height >= contentSize.height - 8;
      if (hold.current !== null) {
        if (Math.abs(y - hold.current) <= 2 || end) hold.current = null;
        return;
      }
      const tops = sections.map((s) => ({ id: s.c.id, at: a.list + (sectionY.current[s.c.id] ?? Infinity) - a.tabsH }));
      setActive((old) => {
        const next = sectionAt({ y, tops, end, current: old });
        return old === next ? old : next;
      });
    },
    [sections, tabbed],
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
          <Skeleton h={180} r={14} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Skeleton w={56} h={56} r={14} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton h={22} w="70%" />
              <Skeleton h={16} w="40%" />
            </View>
          </View>
          <Skeleton h={28} w={260} />
          <Skeleton h={300} />
        </View>
      </Screen>
    );
  }

  const open = openLine(shop, now);
  const offer = shownOffer(world.offers, shop.id, istDay(now));
  const inCart = (id: string) => (cart.shopId === shop.id ? (cart.lines.find((l) => l.itemId === id)?.qty ?? 0) : 0);
  const saved = profile.saved.includes(shop.id);
  const link = `${API_URL}/s/${shop.slug}`;
  const gallery = cardPhotos(shop, 12);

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
    const a = at.current;
    const y = Math.max(0, a.list + (sectionY.current[id] ?? 0) - a.tabsH);
    hold.current = Math.abs(a.y - y) > 2 ? y : null;
    scroller.current?.scrollTo({ y, animated: true });
  };

  const onQuery = (text: string) => {
    // The first letters bring the menu up under the tabs, so what matches shows above the keyboard.
    const tabs = at.current.list - at.current.tabsH;
    if (text && !query && at.current.y < tabs) scroller.current?.scrollTo({ y: tabs, animated: false });
    setQuery(text);
  };

  return (
    <Screen pad={[0, 0, 0]} scroll={false} dock={dock}>
      <View style={{ paddingTop: 40, paddingBottom: 4, paddingHorizontal: 20, backgroundColor: color.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: lifted ? color.rule : "transparent" }}>
        <View style={{ height: 44, flexDirection: "row", alignItems: "center" }}>
          <IconButton name="back" label="Back" onPress={() => goBack()} style={{ marginLeft: -10 }} />
          <ShopSearchBar
            open={searching}
            onOpen={() => setSearching(true)}
            onClose={() => {
              setQuery("");
              setSearching(false);
              searchRef.current?.blur();
            }}
            query={query}
            onQuery={onQuery}
            inputRef={searchRef}
            placeholder={`Search ${shop.name}`}
            extras={
              <>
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
              </>
            }
          />
          {named && !searching ? (
            <Animated.View
              entering={FadeIn.duration(motion.t2)}
              exiting={FadeOut.duration(motion.t1)}
              pointerEvents="none"
              style={{ position: "absolute", left: 36, right: 142, top: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <ShopLogo shop={shop} size={24} />
              <Text size={15} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
                {shop.name}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </View>

      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        stickyHeaderIndices={[1]}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          hold.current = null;
        }}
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
        <View style={{ paddingTop: 4, paddingHorizontal: 20, paddingBottom: 12 }}>
          {gallery.length ? (
            <View style={{ aspectRatio: 16 / 9, borderRadius: 14, overflow: "hidden", backgroundColor: color.counter }}>
              <PhotoPager
                photos={gallery}
                ratio={16 / 9}
                priority
                inset={12}
                alt={(i) => (i === 0 && shop.cover ? `${shop.name}, from outside` : `${shop.name}, photo ${i + 1} of ${gallery.length}`)}
              />
            </View>
          ) : null}
          <View
            onLayout={(e: LayoutChangeEvent) => {
              at.current.name = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: gallery.length ? 16 : 8 }}
          >
            <ShopLogo shop={shop} size={56} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Headline size={22} numberOfLines={2}>
                {shop.name}
              </Headline>
              {shop.local ? (
                <Text size={15} lh={1.4} color={color.smoke} numberOfLines={1} style={{ fontFamily: SCRIPT_FONT[shop.script] }}>
                  {shop.local}
                </Text>
              ) : null}
            </View>
          </View>
          <Text size={14} muted style={{ marginTop: 8 }}>
            {kindWord[shop.kind]} in {shop.area}, {shop.city}
          </Text>
          {shop.tagline ? (
            <Text size={15} style={{ marginTop: 4 }}>
              {shop.tagline}
            </Text>
          ) : null}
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
                <Text size={14} weight={600}>
                  {offer.code}
                </Text>
                : {offerWords(offer, istDay(now))}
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
        </View>

        <View
          onLayout={(e: LayoutChangeEvent) => {
            at.current.tabsH = e.nativeEvent.layout.height;
          }}
          style={tabbed ? { backgroundColor: color.paper, borderBottomWidth: 1, borderBottomColor: color.rule } : undefined}
        >
          {tabbed ? (
            <ScrollView
              ref={strip}
              horizontal
              showsHorizontalScrollIndicator={false}
              onLayout={(e) => {
                at.current.strip = e.nativeEvent.layout.width;
              }}
              contentContainerStyle={{ gap: 4, paddingHorizontal: 12 }}
              accessibilityRole="tablist"
              accessibilityLabel="Menu sections"
            >
              {sections.map((s) => {
                const on = shownTab === s.c.id;
                return (
                  <Pressable
                    key={s.c.id}
                    onLayout={(e) => {
                      tabX.current[s.c.id] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
                    }}
                    accessibilityRole="tab"
                    aria-selected={on}
                    onPress={() => jump(s.c.id)}
                    style={{ paddingTop: 10, paddingBottom: 9, paddingHorizontal: 8, borderBottomWidth: 3, borderBottomColor: on ? color.ink : "transparent" }}
                  >
                    <Text size={15} weight={600} color={on ? color.ink : color.smoke}>
                      {s.c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        <View
          onLayout={(e: LayoutChangeEvent) => {
            at.current.list = e.nativeEvent.layout.y;
          }}
          style={{ paddingHorizontal: 20 }}
        >
          {!sections.length && (
            <Text muted style={{ paddingVertical: 20 }}>
              {query ? `Nothing on the menu matches “${query}”` : "The menu is empty for now"}
            </Text>
          )}
          {sections.map((s, i) => (
            <View
              key={s.c.id}
              onLayout={(e) => {
                sectionY.current[s.c.id] = e.nativeEvent.layout.y;
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, paddingTop: i === 0 ? 16 : 28, paddingBottom: 4 }}>
                <Text size={18} weight={600} accessibilityRole="header" style={{ flexShrink: 1 }}>
                  {s.c.name}
                </Text>
                <Text size={13} muted>
                  {plural(s.items.length, "item")}
                </Text>
              </View>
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
          <Text size={14} weight={600}>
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
          <Text size={14} weight={600}>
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


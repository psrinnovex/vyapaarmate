import { Fragment, useState, type ReactNode } from "react";
import { FlatList, Pressable, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { awayText, CARD_GAP, cardColumns, cardPhotos, placeLine, waysOf } from "@shared/shop-card";
import { inr } from "@shared/sync/format";
import type { Item, Shop, ShopKind, World } from "@shared/sync/model";
import { Clay, color, Flash, FoodMark, font, Headline, LiveDot, Num, Photo, Skeleton, Text, type ClayName } from "@/ui";
import { routes } from "@/routes";
import { dishStatus, kindWord, openLine, queueOf } from "./data";

const RATIO = 4 / 3;
const KIND_CLAY: Record<ShopKind, ClayName> = {
  tiffin: "steaming_bowl",
  kitchen: "curry_rice",
  bakery: "shortcake",
  kirana: "shopping_cart",
  salon: "barber_pole",
  clinic: "stethoscope",
};
export const SCRIPT_FONT = { te: font.te, kn: font.kn, hi: font.hi } as const;

/** The shop's logo in a rounded square, or a picture of its kind until it has one. */
export function ShopLogo({ shop, size }: { shop: Shop; size: number }) {
  const r = Math.round(size / 4);
  return shop.logo ? (
    <Photo value={shop.logo} alt="" ratio={1} radius={r} style={{ width: size, borderWidth: 1, borderColor: color.rule }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: color.counter, alignItems: "center", justifyContent: "center" }}>
      <Clay name={KIND_CLAY[shop.kind]} size={Math.round(size * 0.64)} />
    </View>
  );
}

/**
 * Photos to swipe through one at a time, with dots for where you are. It fills its parent, which
 * sets the shape. Without `alt` the photos are for looking only (a card's link carries the words).
 */
export function PhotoPager({ photos, ratio, alt, onPress, priority = false, inset = 8 }: { photos: string[]; ratio: number; alt?: (i: number) => string; onPress?: () => void; priority?: boolean; inset?: number }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const at = Math.min(photos.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (at !== page) setPage(at);
  };
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ flex: 1 }}>
      {width ? (
        <FlatList
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={photos}
          keyExtractor={(id) => id}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
          onScroll={onScroll}
          scrollEventThrottle={32}
          renderItem={({ item, index }) => {
            const photo = <Photo value={item} alt={alt?.(index) ?? ""} ratio={ratio} priority={priority && index === 0} />;
            return onPress ? (
              <Pressable onPress={onPress} style={{ width }}>
                {photo}
              </Pressable>
            ) : (
              <View style={{ width }}>{photo}</View>
            );
          }}
        />
      ) : null}
      {photos.length > 1 ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", right: inset, bottom: inset, flexDirection: "row", gap: 4, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
          {photos.map((id, i) => (
            <View key={id} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: i === page ? color.paper : "rgba(255,255,255,0.5)" }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** "Open till 10:30 pm, ready in 15 min", "Queue open, 3 waiting" or why the shop is closed. */
export function cardStatus(world: World, shop: Shop, now: number) {
  const open = openLine(shop, now);
  if (!open.open) return { ok: false, text: open.text };
  if (shop.kind === "clinic") return { ok: true, text: `Queue open, ${queueOf(world, shop.id, now).waiting.length} waiting` };
  if (shop.kind === "salon") return { ok: true, text: `${open.text}, taking bookings` };
  return { ok: true, text: `${open.text}, ${shop.kind === "kirana" ? "packs" : "ready"} in ${shop.prepMinutes} min` };
}

/** The frame every shop and business card shares (Home's). */
export const CARD: ViewStyle = { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: color.rule, overflow: "hidden", backgroundColor: color.paper };

/**
 * The top of a card: the photos to swipe through, with the logo on them, or the logo (else a picture
 * of the kind) until there are photos. `corner` sits over the top right and stays reachable.
 */
export function CardPhotos({ photos, logo, kind, onPress, first = false, corner }: { photos: string[]; logo?: string | null; kind: string; onPress: () => void; first?: boolean; corner?: ReactNode }) {
  return (
    <View style={{ aspectRatio: RATIO, backgroundColor: color.counter }}>
      {/* The photos are for looking; the details below are the card's one link for screen readers. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1 }}>
        {photos.length ? (
          <PhotoPager photos={photos} ratio={RATIO} onPress={onPress} priority={first} />
        ) : (
          <Pressable onPress={onPress} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            {logo ? <Photo value={logo} alt="" ratio={1} radius={12} style={{ width: 56 }} /> : <Clay name={KIND_CLAY[kind as ShopKind] ?? "convenience_store"} size={40} />}
          </Pressable>
        )}
        {photos.length && logo ? (
          <View pointerEvents="none" style={{ position: "absolute", left: 8, bottom: 8, padding: 2, borderRadius: 8, backgroundColor: color.paper }}>
            <Photo value={logo} alt="" ratio={1} radius={6} style={{ width: 28 }} />
          </View>
        ) : null}
      </View>
      {corner ? <View style={{ position: "absolute", top: 8, right: 8 }}>{corner}</View> : null}
    </View>
  );
}

/**
 * Cards in rows, as many to a row as the list's width and the person's text size allow (one on small
 * phones or with large text, two on phones, three on tablets); a short last row keeps each card's width.
 */
export function CardGrid<T extends { id: string }>({ items, render, loading = false, style }: { items: T[]; render: (item: T, index: number) => ReactNode; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const cols = cardColumns(width, fontScale);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={[{ gap: CARD_GAP }, style]}>
      {loading ? (
        <View style={{ flexDirection: "row", gap: CARD_GAP }}>
          {Array.from({ length: cols }, (_, i) => (
            <View key={i} style={{ flex: 1 }}>
              <Skeleton h={232} r={14} />
            </View>
          ))}
        </View>
      ) : (
        rows.map((row, r) => (
          <View key={row[0].id} style={{ flexDirection: "row", gap: CARD_GAP }}>
            {row.map((item, i) => (
              <Fragment key={item.id}>{render(item, r * cols + i)}</Fragment>
            ))}
            {Array.from({ length: cols - row.length }, (_, i) => (
              <View key={`gap-${i}`} style={{ flex: 1 }} />
            ))}
          </View>
        ))
      )}
    </View>
  );
}

/**
 * A shop in the customer's list (Home), as many to a row as the width and text size allow: its photos to swipe through with the logo on
 * them, then its name in English and in its own script, what it is, how far, whether it is open and how
 * to order. A shop without photos yet shows its logo, or a picture of its kind, on the same panel.
 */
export function ShopPhotoCard({ shop, km, status, first = false, corner }: { shop: Shop; km: number | null; status: { ok: boolean; text: string }; first?: boolean; /** Over the photos' top right: a heart to unsave, say. */ corner?: ReactNode }) {
  const open = () => router.push(routes.customer.shop(shop.slug));
  const place = placeLine(shop, km, kindWord[shop.kind]);
  const ways = waysOf(shop);

  return (
    <View style={CARD}>
      <CardPhotos photos={cardPhotos(shop)} logo={shop.logo} kind={shop.kind} onPress={open} first={first} corner={corner} />

      <Pressable
        onPress={open}
        accessibilityRole="link"
        accessibilityLabel={`${shop.name}, ${place}. ${status.text}${ways.length ? `. ${ways.join(", ")}` : ""}`}
        style={({ pressed }) => ({ flex: 1, paddingTop: 8, paddingHorizontal: 12, paddingBottom: 12, gap: 2, backgroundColor: pressed ? color.counter : color.paper })}
      >
        <Text size={15} weight={600} lh={1.35} numberOfLines={1}>
          {shop.name}
        </Text>
        {shop.local ? (
          <Text size={13} lh={1.4} color={color.smoke} style={{ fontFamily: SCRIPT_FONT[shop.script] }} numberOfLines={1}>
            {shop.local}
          </Text>
        ) : null}
        <Text size={13} lh={1.4} muted numberOfLines={1}>
          {place}
        </Text>
        <Flash id={shop.id} style={{ alignSelf: "flex-start" }}>
          <Text size={13} lh={1.4} weight={600} color={status.ok ? color.leaf : color.alert} numberOfLines={2}>
            {status.text}
          </Text>
        </Flash>
        {ways.length ? (
          <Text size={12} lh={1.4} muted numberOfLines={1} style={{ marginTop: "auto", paddingTop: 4 }}>
            {ways.join(", ")}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

/**
 * A dish (or a salon service, or a consultation) in search, on Home's card: its photo, else the
 * shop's logo or a picture of the kind, then its name and price, which shop and how far, and
 * whether it can be had now.
 */
export function DishCard({ item, shop, km, first = false, onPress }: { item: Item; shop: Shop; km: number | null; first?: boolean; onPress: () => void }) {
  const status = dishStatus(item, shop);
  const place = km === null ? shop.area : awayText(km);
  return (
    <View style={CARD}>
      <CardPhotos photos={item.photo ? [item.photo] : []} logo={shop.logo} kind={shop.kind} onPress={onPress} first={first} />
      <Pressable
        onPress={onPress}
        accessibilityRole="link"
        accessibilityLabel={`${item.name}, ${inr(item.price)}, ${shop.name}, ${place}. ${status.text}`}
        style={({ pressed }) => ({ flex: 1, paddingTop: 8, paddingHorizontal: 12, paddingBottom: 12, gap: 2, backgroundColor: pressed ? color.counter : color.paper })}
      >
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          {item.food ? (
            <View style={{ marginTop: 2 }}>
              <FoodMark food={item.food} />
            </View>
          ) : null}
          <Text size={15} weight={600} lh={1.35} muted={!status.ok} numberOfLines={2} style={{ flexShrink: 1 }}>
            {item.name}
          </Text>
        </View>
        <Num size={16} color={status.ok ? color.ink : color.smoke}>
          {inr(item.price)}
        </Num>
        <Text size={13} lh={1.4} muted numberOfLines={1}>
          {shop.name}
        </Text>
        <Text size={13} lh={1.4} muted numberOfLines={1}>
          {place}
        </Text>
        <Flash id={item.id} style={{ alignSelf: "flex-start" }}>
          <Text size={13} lh={1.4} weight={600} color={status.ok ? color.leaf : color.alert} numberOfLines={2}>
            {status.text}
          </Text>
        </Flash>
      </Pressable>
    </View>
  );
}

/**
 * The top of a shop's page, the same for food, kirana, salons and clinics: its photos to swipe,
 * then its logo with its name in English and its own script, what and where it is, and its line.
 */
export function ShopIntro({ shop, onNameLayout }: { shop: Shop; onNameLayout?: (e: LayoutChangeEvent) => void }) {
  const gallery = cardPhotos(shop, 12);
  return (
    <>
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
      <View onLayout={onNameLayout} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: gallery.length ? 16 : 8 }}>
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
    </>
  );
}

/** Whether the shop is open, as a pill: green with a live dot while open, red with when it opens. */
export function OpenChip({ shop, open }: { shop: Shop; open: { open: boolean; text: string } }) {
  return (
    <Flash id={shop.id} style={{ borderRadius: 999 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: open.open ? color.doneBg : color.alertBg }}>
        {open.open && <LiveDot size={8} />}
        <Text size={13} weight={600} lh={1} color={open.open ? color.done : color.alert}>
          {open.text}
        </Text>
      </View>
    </Flash>
  );
}

/**
 * An order or a booking in a list (Orders, Bookings, Home's Order again), on the card frame: the
 * shop's logo, its name with a status pill, what was ordered, the total, and one button. The live
 * order at the top of Orders has the slip's black border.
 */
export function OrderCard({ shop, line, total, chip, action, onPress, label, live = false }: { shop: Shop; line: string; total?: number; chip?: ReactNode; action?: ReactNode; onPress: () => void; label: string; live?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: live ? 2 : 1, borderColor: live ? color.ink : color.rule, backgroundColor: color.paper }}>
      <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}>
        <ShopLogo shop={shop} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Text size={15} weight={600} lh={1.35} numberOfLines={1} style={{ flexShrink: 1 }}>
              {shop.name}
            </Text>
            {chip}
          </View>
          <Text size={13} lh={1.4} muted numberOfLines={2}>
            {line}
          </Text>
          {total !== undefined ? <Num size={15}>{inr(total)}</Num> : null}
        </View>
      </Pressable>
      {action}
    </View>
  );
}

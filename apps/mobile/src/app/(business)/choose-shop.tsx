import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { cardPhotos } from "@shared/shop-card";
import { businessLimit, limitLine, placeLine, planOf, reviewWords, type MyBusiness } from "@shared/sync/businesses";
import { isService } from "@shared/sync/model";
import { Button, Chip, color, Headline, Muted, Screen, Text, toast } from "@/ui";
import { CARD, CardGrid, CardPhotos, SCRIPT_FONT } from "@/screens/customer/shop-card";
import { isBusiness, useAccount, useClock, useSnapshot } from "@/sync";
import { isToday, shopOrders } from "@/screens/business/live";
import { openBusiness, startAnotherBusiness, useMyBusinesses } from "@/screens/business/businesses";
import { routes } from "@/routes";

const SCRIPTS = ["te", "kn", "hi"] as const;

/**
 * BA03 Your businesses: every business this person works on, with where each stands with the
 * VyapaarMate team. Tapping one opens it on this phone. An owner adds another here; it is checked by
 * the team before it takes orders, and shows "Waiting for approval" until then.
 */
export default function ChooseShop() {
  const { loaded, account } = useAccount();
  const { world } = useSnapshot();
  const now = useClock(30_000);
  const { list, failed, reload } = useMyBusinesses();
  const [opening, setOpening] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // A business the team approved while this screen was away shows its new state on return.
  useFocusEffect(useCallback(() => reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  if (loaded && !isBusiness(account)) return <Redirect href={routes.business.signIn} />;
  const owner = account?.role === "owner";

  // Offline: the business open on this phone still opens, from what the phone holds.
  const here = account?.shopId ? world.shops[account.shopId] : undefined;
  const shown: MyBusiness[] | null =
    list ??
    (failed && here
      ? [{ id: here.id, name: here.name, local: here.local, script: here.script, kind: here.kind, area: here.area, city: here.city, status: here.status, reviewNote: here.reviewNote, role: owner ? "owner" : "staff", current: true, plan: planOf(here.plan), logo: here.logo ?? "", photos: cardPhotos(here) }]
      : null);

  const liveLine = (id: string) => {
    const shop = world.shops[id];
    if (!shop) return null;
    const orders = shopOrders(world, id);
    if (isService(shop.kind)) return `${orders.filter((o) => o.status !== "CANCELLED" && isToday(o.slot ?? o.createdAt, now)).length} bookings today`;
    return shop.open ? `Open, ${orders.filter((o) => o.status === "NEW").length} waiting` : "Paused";
  };

  const open = async (business: MyBusiness) => {
    if (!account || opening) return;
    setOpening(business.id);
    try {
      await openBusiness(business, account);
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't open. Try again.", { tone: "bad" });
    } finally {
      setOpening(null);
    }
  };
  const add = async () => {
    if (!account || adding) return;
    setAdding(true);
    // The open business's mobile, for an account without one (codes by email).
    await startAnotherBusiness(account, current?.phone || here?.phone).finally(() => setAdding(false));
  };
  const current = shown?.find((b) => b.current) ?? shown?.[0];
  const count = shown?.length ?? 0;
  // How many businesses this owner may run, from the full list (not known offline).
  const limit = owner && list ? businessLimit(list.map((b) => b.plan)) : null;

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          {current && (
            <Button size="lg" full busy={opening === current.id} onPress={() => void open(current)} testID="continue">
              {count > 1 ? `Open ${current.name}` : "Continue"}
            </Button>
          )}
          {owner &&
            (limit?.note ? (
              <Button tone="out" full onPress={() => router.push(routes.business.settings.plan)} testID="see-plans">
                See plans
              </Button>
            ) : (
              <Button tone="out" full busy={adding} onPress={() => void add()} testID="add-business">
                Add another business
              </Button>
            ))}
        </>
      }
    >
      <Headline size={36} style={{ marginTop: 24 }}>
        Your businesses
      </Headline>
      <Muted size={16} style={{ marginTop: 8 }}>
        {!owner ? "You work at 1 place" : count > 1 ? "Choose the one to open on this phone" : "Open it, or add another business"}
      </Muted>
      <CardGrid
        items={shown ?? []}
        loading={!shown}
        style={{ marginTop: 16 }}
        render={(b, i) => {
          // The open one's photos come from this phone, so they show at once and offline.
          const shop = b.current ? world.shops[b.id] : undefined;
          const photos = shop ? cardPhotos(shop) : (b.photos ?? []);
          return <BusinessCard b={b} photos={photos} logo={shop?.logo ?? b.logo} live={b.current && b.status === "APPROVED" ? liveLine(b.id) : null} staff={!owner} dim={Boolean(opening && opening !== b.id)} first={i === 0} onOpen={() => void open(b)} />;
        }}
      />
      {failed && (
        <Muted size={14} style={{ marginTop: 12 }}>
          Your other businesses show when you are online
        </Muted>
      )}
      {limit && (
        <View style={{ marginTop: 16, gap: 4 }} testID="business-limit">
          <Text weight={600}>{limitLine(limit)}</Text>
          {limit.note ? <Muted size={14}>{limit.note}</Muted> : null}
        </View>
      )}
      <Muted size={14} style={{ marginTop: limit ? 8 : 16 }}>
        {owner ? "Each business keeps its own orders, money and customers, and a new one takes orders once our team approves it" : "Each shop's orders, money and customers stay separate"}
      </Muted>
    </Screen>
  );
}

const TONE = { ok: color.leaf, wait: color.pending, bad: color.alert } as const;

/**
 * One business, on the card the customer's Home uses: its photos (or logo) on top, then its name in
 * English and its own script, where it is, and where it stands with the VyapaarMate team.
 */
function BusinessCard({ b, photos, logo, live, staff, dim, first, onOpen }: { b: MyBusiness; photos: string[]; logo?: string | null; live: string | null; staff: boolean; dim: boolean; first: boolean; onOpen: () => void }) {
  const words = reviewWords(b.status);
  const place = placeLine(b);
  const script = SCRIPTS.find((x) => x === b.script) ?? "te";
  return (
    <View style={[CARD, b.current && { borderWidth: 2, borderColor: color.ink }, { opacity: dim ? 0.6 : 1 }]}>
      <CardPhotos photos={photos} logo={logo} kind={b.kind} onPress={onOpen} first={first} corner={b.current ? <Chip tone="ink">On this phone</Chip> : undefined} />
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        testID={`business-${b.id}`}
        accessibilityLabel={[b.name, place, words.text, live ?? "", b.current ? "open on this phone" : ""].filter(Boolean).join(", ")}
        style={({ pressed }) => ({ flex: 1, paddingTop: 8, paddingHorizontal: 12, paddingBottom: 12, gap: 2, backgroundColor: pressed ? color.counter : color.paper })}
      >
        <Text size={15} weight={600} lh={1.35} numberOfLines={1}>
          {b.name}
        </Text>
        {b.local ? (
          <Text size={13} lh={1.4} color={color.smoke} style={{ fontFamily: SCRIPT_FONT[script] }} numberOfLines={1}>
            {b.local}
          </Text>
        ) : null}
        {place ? (
          <Text size={13} lh={1.4} muted numberOfLines={1}>
            {place}
          </Text>
        ) : null}
        <Text size={13} lh={1.4} weight={600} color={TONE[words.tone]} numberOfLines={2}>
          {words.text}
        </Text>
        {live ? (
          <Text size={13} lh={1.4} muted numberOfLines={1}>
            {live}
          </Text>
        ) : null}
        {staff ? (
          <Text size={12} lh={1.4} muted>
            Staff
          </Text>
        ) : null}
        {b.status === "REJECTED" && b.reviewNote ? (
          <Text size={12} lh={1.4} muted numberOfLines={3} style={{ marginTop: 2 }}>
            {b.reviewNote}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

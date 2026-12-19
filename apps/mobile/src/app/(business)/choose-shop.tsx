import { useCallback, useState } from "react";
import { View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { businessLimit, limitLine, placeLine, planOf, reviewWords, type MyBusiness } from "@shared/sync/businesses";
import { isService } from "@shared/sync/model";
import { Button, Card, Chip, Headline, Muted, Screen, ShopBoard, Skeleton, Slip, Text, toast } from "@/ui";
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
      ? [{ id: here.id, name: here.name, local: here.local, script: here.script, kind: here.kind, area: here.area, city: here.city, status: here.status, reviewNote: here.reviewNote, role: owner ? "owner" : "staff", current: true, plan: planOf(here.plan) }]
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
      {!shown ? (
        <>
          <Skeleton h={112} r={14} style={{ marginTop: 16 }} />
          <Skeleton h={112} r={14} style={{ marginTop: 12 }} />
        </>
      ) : (
        shown.map((b) => {
          const words = reviewWords(b.status);
          const live = b.current && b.status === "APPROVED" ? liveLine(b.id) : null;
          const place = placeLine(b);
          const Box = b.current ? Slip : Card;
          return (
            <Box
              key={b.id}
              onPress={() => void open(b)}
              role="button"
              testID={`business-${b.id}`}
              accessibilityLabel={[b.name, place, words.text, b.current ? "open on this phone" : ""].filter(Boolean).join(", ")}
              style={{ padding: 12, marginTop: 12, gap: 10, opacity: opening && opening !== b.id ? 0.6 : 1 }}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <ShopBoard local={b.local} name={b.name} script={SCRIPTS.find((s) => s === b.script) ?? "te"} size={13} />
                <View style={{ flex: 1 }} />
                {b.current && (
                  <Chip tone="ink" style={{ flexShrink: 0 }}>
                    On this phone
                  </Chip>
                )}
              </View>
              <View style={{ gap: 6 }}>
                {place ? (
                  <Text weight={600} numberOfLines={2}>
                    {place}
                  </Text>
                ) : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 6 }}>
                  <Chip tone={words.tone}>{words.text}</Chip>
                  {live && (
                    <Muted size={15} style={{ flexShrink: 1 }}>
                      {live}
                    </Muted>
                  )}
                  {!owner && <Muted size={15}>Staff</Muted>}
                </View>
                {b.status === "REJECTED" && b.reviewNote ? (
                  <Muted size={14} numberOfLines={3}>
                    {b.reviewNote}
                  </Muted>
                ) : null}
              </View>
            </Box>
          );
        })
      )}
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

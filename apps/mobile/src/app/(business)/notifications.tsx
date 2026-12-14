import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { time } from "@shared/sync/format";
import { arrive, Chip, color, Muted, Screen, Seg, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { TitleBar } from "@/screens/business/parts";
import { buildNotes, type Note, type NoteCat } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";

const CATS: (NoteCat | null)[] = [null, "orders", "money", "account"];
const weekDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

function open(note: Note) {
  const l = note.link;
  if (l.to === "order") router.push(routes.business.order(l.id));
  else if (l.to === "item") router.push(routes.business.item(l.id));
  else if (l.to === "customer") router.push(routes.business.customer(l.id));
  else if (l.to === "mitra") router.push(routes.business.mitra.today);
  else if (l.to === "week") router.push(routes.business.mitra.week);
  else if (l.to === "plan") router.push(routes.business.settings.plan);
  else router.push(routes.business.money);
}

/**
 * B39 Notifications: new orders, UPI to check, stock, ratings, Mitra's plan and report, plan and
 * balance reminders, all from the business's own records (features/notes, as on the website).
 * Read marks are kept on this phone.
 */
export default function Notifications() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(30_000);
  const reduce = useReduceMotion();
  const [tab, setTab] = useState(0);
  const notes = useMemo(() => (shopId ? buildNotes(world, shopId, now) : []).filter((n) => !CATS[tab] || n.cat === CATS[tab]), [world, shopId, now, tab]);
  const unread = notes.filter((n) => !ops.read[n.id]);

  const tap = (n: Note) => {
    if (shopId) setOps(shopId, (s) => ({ read: { ...s.read, [n.id]: Date.now() } }));
    open(n);
  };
  const readAll = () => {
    if (!shopId || !unread.length) return;
    const ids = unread.map((n) => n.id);
    setOps(shopId, (s) => ({ read: { ...s.read, ...Object.fromEntries(ids.map((id) => [id, Date.now()])) } }));
    toast(`${ids.length} marked read`, {
      tone: "ok",
      action: {
        label: "Undo",
        onPress: () =>
          setOps(shopId, (s) => {
            const read = { ...s.read };
            ids.forEach((id) => delete read[id]);
            return { read };
          }),
      },
    });
  };

  const group = (week: boolean, label: string) => {
    const list = notes.filter((n) => n.week === week);
    if (!list.length) return null;
    return (
      <View>
        <Text weight={700} style={{ marginTop: 16 }}>
          {label}
        </Text>
        <View style={{ marginTop: 4 }}>
          {list.map((n, i) => {
            const isUnread = !ops.read[n.id];
            return (
              <Animated.View key={n.id} entering={reduce ? undefined : arrive.fromTop} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
                <Pressable
                  onPress={() => tap(n)}
                  accessibilityRole="link"
                  accessibilityLabel={`${n.title}${n.rest ?? ""}${isUnread ? ", unread" : ""}. ${n.sub}`}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    gap: 12,
                    alignItems: "center",
                    paddingVertical: 12,
                    borderBottomWidth: i === list.length - 1 ? 0 : 1,
                    borderBottomColor: color.rule,
                    backgroundColor: pressed ? color.counter : "transparent",
                  })}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text lh={1.35}>
                      {isUnread ? <Text weight={700}>{n.title}</Text> : n.title}
                      {n.rest}
                    </Text>
                    <Muted size={14}>{[n.sub, n.timeless ? "" : week ? weekDay.format(n.at).replace(",", "") : time(n.at)].filter(Boolean).join(", ")}</Muted>
                  </View>
                  {n.chip && <Chip tone={n.chip[0]}>{n.chip[1]}</Chip>}
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Notifications" action={{ label: "Mark all read", onPress: readAll, disabled: !unread.length }} />
      <Seg items={["All", "Orders", "Money", "Account"]} index={tab} onChange={setTab} label="Show" style={{ marginTop: 8 }} />
      {!ready ? (
        <>
          <Skeleton h={48} style={{ marginTop: 16 }} />
          <Skeleton h={48} style={{ marginTop: 8 }} />
          <Skeleton h={48} style={{ marginTop: 8 }} />
        </>
      ) : (
        <LayoutAnimationConfig skipEntering key={tab}>
          {group(false, "Today")}
          {group(true, "This week")}
          {!notes.length && <Muted style={{ marginTop: 16 }}>Nothing here yet. New orders, payments to check and low stock show here.</Muted>}
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

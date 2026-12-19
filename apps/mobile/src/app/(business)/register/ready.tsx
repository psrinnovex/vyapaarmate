import { useEffect } from "react";
import { Pressable, Share, View } from "react-native";
import { router, type Href } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Button, Chip, color, Headline, haptic, Icon, motion, Screen, Text, toast, useReduceMotion } from "@/ui";
import { isBusiness, useAccount, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { READY_TASKS, READY_WORDS, readyDone, slugOf, type ReadyTarget } from "@/screens/business/join/logic";
import { JoinLoading, openSite, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";

const TARGET: Record<Exclude<ReadyTarget, "test">, Href> = {
  menu: routes.business.join.menu,
  profile: routes.business.settings.profile,
  bank: routes.business.settings.bank,
  whatsapp: routes.business.settings.whatsapp,
  qr: routes.business.settings.qr,
  staff: routes.business.settings.staff,
};

/** B12 Get your counter ready: the checklist after approval; each task can be done or ticked off by hand. */
export default function RegisterReady() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const { world } = useSnapshot();
  const { account } = useAccount();
  const count = READY_TASKS.filter((t) => readyDone(d, t.key)).length;
  const reduce = useReduceMotion();
  const fill = useSharedValue(count / 7);
  useEffect(() => {
    fill.value = reduce ? count / 7 : withTiming(count / 7, { duration: motion.t4, easing: motion.ease });
  }, [count, reduce, fill]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  if (!loaded) return <JoinLoading />;

  const slug = (d.shopId && world.shops[d.shopId]?.slug) || slugOf(d.shopName);
  const link = `vyapaarmate.com/b/${slug}`;
  const mark = (key: string, on: boolean) => joinStore.set((cur) => ({ ready: { ...cur.ready, [key]: on } }));

  const go = (key: string, to: ReadyTarget) => {
    mark(key, true);
    if (to === "test") openSite(`/s/${slug}`);
    else router.push(TARGET[to]);
  };

  const share = async () => {
    try {
      await Share.share({ message: `Order from ${d.shopName || "our shop"}: https://${link}`, url: `https://${link}`, title: d.shopName });
    } catch {
      toast(`Your link: ${link}`, { tone: "info" });
    }
    if (isBusiness(account)) {
      if (router.canDismiss()) router.dismissAll();
      router.replace(routes.business.counter);
    } else {
      toast("Sign in to open your counter", { tone: "info" });
      router.replace(routes.business.signIn);
    }
  };

  return (
    <Screen
      pad={[56, 16, 0]}
      dock={
        <Button size="lg" full icon="share" onPress={() => void share()}>
          Share your link on WhatsApp
        </Button>
      }
    >
      <Chip tone="ok" icon="check" height={32}>
        Approved
      </Chip>
      <Headline size={36} style={{ marginTop: 16 }}>
        Get your counter ready
      </Headline>
      <Text size={15} style={{ marginTop: 8 }} accessibilityLiveRegion="polite">
        {READY_WORDS[count]} of seven done. Your link is live: <Text weight={600}>{link}</Text>
      </Text>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Setup progress"
        accessibilityValue={{ min: 0, max: 7, now: count }}
        style={{ height: 8, borderRadius: 4, backgroundColor: color.counter, marginTop: 16, overflow: "hidden" }}
      >
        <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: color.signal }, bar]} />
      </View>
      <View style={{ marginTop: 12 }}>
        {READY_TASKS.map((t, i) => {
          const on = readyDone(d, t.key);
          return (
            <View key={t.key} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i < READY_TASKS.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={on ? `${t.label}: done. Mark as not done` : `${t.label}: mark as done`}
                hitSlop={10}
                onPress={() => {
                  haptic.select();
                  mark(t.key, !on);
                }}
                style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: on ? color.leaf : "transparent", borderWidth: on ? 0 : 2, borderColor: color.ink, alignItems: "center", justifyContent: "center" }}
              >
                {on && <Icon name="check" size={14} color={color.paper} strokeWidth={3} />}
              </Pressable>
              <Text weight={on ? 400 : 600} muted={on} style={{ flex: 1, textDecorationLine: on ? "line-through" : "none" }}>
                {t.label}
              </Text>
              {!on && (
                <Button tone="out" size="sm" onPress={() => go(t.key, t.to)}>
                  {t.action}
                </Button>
              )}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import * as WebBrowser from "expo-web-browser";
import { Act, color, Headline, Icon, Muted, Screen, Skeleton, Text, useReduceMotion } from "@/ui";
import { API_URL } from "@/sync/config";
import { joinStore } from "./store";

const MARK = require("../../../../assets/brand/mark-on-light.png");

/** The mark and the name, as on B01. */
export function Brand() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Image source={MARK} style={{ width: 32, height: 32 }} accessible={false} />
      <Headline size={20} accessibilityRole="text">
        VyapaarMate
      </Headline>
    </View>
  );
}

/** Opens one of the website's pages (terms, seller agreement, privacy) in the in-app browser. */
export function openSite(path: string) {
  void WebBrowser.openBrowserAsync(`${API_URL}${path}`).catch(() => undefined);
}

/** A link to a page on the website, inside a sentence. */
export function SiteLink({ path, children }: { path: string; children: ReactNode }) {
  return (
    <Act weight={600} onPress={() => openSite(path)}>
      {children}
    </Act>
  );
}

/** Registration screens wait for the saved answers before showing their fields (a few ms). */
export function useJoinLoaded() {
  const loaded = joinStore.useLoaded();
  return loaded;
}

export function JoinLoading() {
  return (
    <Screen pad={[48, 16, 0]}>
      <Skeleton w={120} h={20} />
      <Skeleton h={36} style={{ marginTop: 18 }} />
      <Skeleton h={48} style={{ marginTop: 20 }} />
      <Skeleton h={48} style={{ marginTop: 14 }} />
    </Screen>
  );
}

/** B10's timeline dots: done (green tick), now (breathing green), to do (grey ring). */
export function StageDot({ state }: { state: "done" | "now" | "todo" }) {
  if (state === "done")
    return (
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" }}>
        <Icon name="check" size={14} color={color.paper} strokeWidth={3} />
      </View>
    );
  if (state === "now") return <Breathing />;
  return <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: "#C4CBC1" }} />;
}

function Breathing() {
  const reduce = useReduceMotion();
  const ring = useSharedValue(5);
  useEffect(() => {
    if (!reduce) ring.value = withRepeat(withTiming(9, { duration: 900 }), -1, true);
    return () => cancelAnimation(ring);
  }, [reduce, ring]);
  const halo = useAnimatedStyle(() => ({ top: -ring.value, left: -ring.value, right: -ring.value, bottom: -ring.value, borderRadius: 13 + ring.value }));
  return (
    <View style={{ width: 26, height: 26 }}>
      <Animated.View style={[{ position: "absolute", backgroundColor: "rgba(30,201,38,0.18)" }, halo]} />
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: color.signal }} />
    </View>
  );
}

/** One stage of B10's timeline. */
export function Stage({ state, title, sub, last }: { state: "done" | "now" | "todo"; title: string; sub: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 14, paddingBottom: last ? 0 : 16 }}>
      <StageDot state={state} />
      <View style={{ flex: 1 }}>
        <Text weight={600} lh={1.4}>
          {title}
        </Text>
        <Muted size={14}>{sub}</Muted>
      </View>
    </View>
  );
}

/** The round 64 px mark at the top of B08b (paid) and B08c (failed). */
export function ResultMark({ ok }: { ok: boolean }) {
  return (
    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: ok ? color.signal : color.alertBg, alignItems: "center", justifyContent: "center" }}>
      <Icon name={ok ? "check" : "close"} size={ok ? 32 : 30} color={ok ? color.ink : color.alert} />
    </View>
  );
}

/** A bullet list line. */
export function Bullet({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, paddingLeft: 6 }}>
      <Text size={15}>•</Text>
      <Text size={15} style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** Ticks the clock every second, for "send again in 0:41". */
export function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

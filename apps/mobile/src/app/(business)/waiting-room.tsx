import { useEffect, useRef } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { time } from "@shared/sync/format";
import { arrive, color, IconButton, Num, Screen, ShopBoard, Text, useReduceMotion } from "@/ui";
import { useClock } from "@/sync";
import { router } from "expo-router";
import { routes } from "@/routes";
import { useQuietAlerts } from "@/screens/business/live-alerts";
import { chime } from "@/screens/business/sound";
import { clinicToken, doctorOnDuty, queueOf } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { clinicStore, useLocal } from "@/screens/business/stores";

/**
 * B57 Waiting-room screen (a TV or tablet facing the patients): the token being seen and the next
 * three, never names. A chime when a new token is called. Landscape on a TV, stacked on a phone.
 */
export default function WaitingRoom() {
  const { world, ready, shop, shopId, fits } = useShop("clinic");
  const clinic = useLocal(clinicStore);
  const now = useClock(10_000);
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const seen = useRef<string | null | undefined>(undefined);
  useQuietAlerts();
  const { seeing, waiting } = queueOf(world, shopId, clinic, now);
  const seeingId = seeing?.id ?? null;
  useEffect(() => {
    if (!ready) return;
    if (seen.current !== undefined && seeingId && seeingId !== seen.current) chime("call");
    seen.current = seeingId;
  }, [ready, seeingId]);
  if (!fits) return <NotForThisShop title="The waiting-room screen is for clinics" text="This shop takes orders. Find them on the Orders tab." />;

  const wide = width > height;
  const k = wide ? Math.min(width / 1280, height / 720) : Math.min(width / 600, 1);
  const s = (n: number) => Math.round((n * k) / 4) * 4 || 4;
  const doctor = doctorOnDuty(clinic);
  const nextUp = [...waiting.filter((o) => o.status === "ACCEPTED" && !clinic.skipped.includes(o.id)), ...waiting.filter((o) => o.status !== "ACCEPTED" || clinic.skipped.includes(o.id))].slice(0, 3);

  return (
    <Screen night scroll={false} pad={[s(40), s(56), 0]} contentStyle={{ maxWidth: 10000, paddingBottom: s(32) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: s(20) }}>
        <IconButton name="back" label="Back to reception" color={color.nightMuted} onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.business.reception))} style={{ marginLeft: -12 }} />
        {shop && <ShopBoard shop={shop} size={s(26)} style={{ backgroundColor: color.nightRaised }} />}
        <Text size={s(24)} muted style={{ flex: 1 }} numberOfLines={1}>
          {doctor?.name ?? ""}
        </Text>
        <Num size={s(40)} color={color.paper}>
          {time(now)}
        </Num>
      </View>
      <View style={{ flex: 1, flexDirection: wide ? "row" : "column", gap: s(40), marginTop: s(40) }}>
        <View accessibilityLiveRegion="assertive" style={{ flex: wide ? 1.3 : undefined, backgroundColor: color.nightRaised, borderRadius: 28, paddingVertical: s(32), paddingHorizontal: s(40), justifyContent: "center", overflow: "hidden" }}>
          <Text size={s(34)} muted>
            {seeing ? "Now seeing token" : "The doctor will call you soon"}
          </Text>
          <Animated.View key={seeingId ?? "none"} entering={reduce ? undefined : arrive.fade}>
            <Num size={s(wide ? 260 : 200)} lh={1} color={color.signal}>
              {seeing ? clinicToken(seeing) : "–"}
            </Num>
          </Animated.View>
        </View>
        <View style={{ flex: 1, justifyContent: "center", gap: s(16) }}>
          <Text size={s(30)} muted>
            Next
          </Text>
          {nextUp.map((o, i) => (
            <Animated.View key={o.id} entering={reduce ? undefined : arrive.fade} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderBottomWidth: i < nextUp.length - 1 ? 2 : 0, borderBottomColor: color.nightRule, paddingBottom: s(12), gap: 12 }}>
              <Num size={s(i ? 80 : 96)} lh={1} color={i ? color.nightMuted : color.paper}>
                {clinicToken(o)}
              </Num>
              {i === 0 && (
                <Text size={s(26)} color={color.paper}>
                  Please be ready
                </Text>
              )}
            </Animated.View>
          ))}
          {ready && !nextUp.length && (
            <Text size={s(26)} muted>
              Nobody else is waiting
            </Text>
          )}
        </View>
      </View>
      <Text size={s(22)} muted style={{ marginTop: s(24) }}>
        Join the queue from your phone: scan the QR at the reception desk. Token numbers only; no names are shown.
      </Text>
    </Screen>
  );
}

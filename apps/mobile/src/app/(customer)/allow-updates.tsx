import { useState } from "react";
import { Platform, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { time } from "@shared/sync/format";
import { Button, Clay, color, haptic, Headline, Num, Panel, Screen, Text, toast } from "@/ui";
import { askForNotifications, useClock } from "@/sync";
import { routes } from "@/routes";
import { goBack } from "@/screens/customer/kit";
import { markWelcomed } from "@/screens/customer/onboarding";

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

/**
 * CA05 Know the moment it's ready: explains, then asks for push permission (src/sync/push) and
 * registers this phone for its own orders, bookings and queue place. The last first-run page.
 */
export default function AllowUpdates() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const now = useClock(30_000);
  const [busy, setBusy] = useState(false);

  const next = () => {
    if (first) {
      markWelcomed();
      router.replace(routes.customer.home);
    } else goBack(routes.customer.settings);
  };

  const turnOn = async () => {
    setBusy(true);
    const allowed = await askForNotifications().catch(() => false);
    setBusy(false);
    if (allowed) {
      haptic.success();
      toast("Updates are on", { tone: "ok" });
    } else if (Platform.OS !== "web") {
      toast("Updates are off. Turn them on in your phone's settings any time.", { tone: "info", ms: 4500 });
    }
    next();
  };

  return (
    <Screen
      back={!first}
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={() => void turnOn()} haptic="none">
            Turn on updates
          </Button>
          <Button tone="ghost" size="lg" full onPress={next}>
            Not now
          </Button>
        </>
      }
    >
      <View style={{ marginTop: 8, borderRadius: 24, backgroundColor: color.ink, paddingTop: 24, paddingHorizontal: 16, paddingBottom: 20 }} accessible={false}>
        <Clay name="bell" size={76} style={{ position: "absolute", right: -4, top: -12, transform: [{ rotate: "14deg" }] }} />
        <Num size={52} lh={1} color={color.paper} center>
          {time(now).replace(/ (am|pm)$/, "")}
        </Num>
        <Text size={13} color={color.nightMuted} center style={{ marginTop: 4 }}>
          {longDay.format(now).replace(",", "")}
        </Text>
        <View style={{ backgroundColor: "rgba(255,255,255,0.94)", borderRadius: 16, paddingVertical: 12, paddingHorizontal: 12, marginTop: 20, flexDirection: "row", gap: 12 }}>
          <Image source={require("../../../assets/brand/mark-on-light.png")} style={{ width: 32, height: 32, borderRadius: 8 }} />
          <Text size={14} lh={1.35} style={{ flex: 1 }}>
            <Text size={14} weight={700}>
              Sri Sai Tiffins
            </Text>
            {"\n"}Order #142 is ready. Show token 142 at the counter.
          </Text>
          <Text size={12} muted>
            now
          </Text>
        </View>
      </View>
      <Headline size={32} style={{ marginTop: 24 }}>
        Know the moment it&apos;s ready
      </Headline>
      <Text style={{ marginTop: 8 }}>Turn on updates for your own orders, bookings and your place in a clinic queue. No ads.</Text>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Offers come only from shops you say yes to, and you can stop them any time in Privacy and consent
        </Text>
      </Panel>
    </Screen>
  );
}

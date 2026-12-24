import { useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { Act, Button, color, haptic, Icon, Panel, Row, Screen, ShopBoard, Skeleton, Text, toast, type IconName } from "@/ui";
import { signOut, SYNC_MODE, unregisterPushToken, useAccount, useBusinessId, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { planLine } from "@shared/plan-line";
import { HomeIconRow } from "@/screens/home-icon";

const TILES: { label: string; icon: IconName; to: Href }[] = [
  { label: "Bookings", icon: "calendar", to: routes.business.bookings },
  { label: "Customers", icon: "users", to: routes.business.customers },
  { label: "Offers", icon: "tag", to: routes.business.offers },
  { label: "WhatsApp", icon: "chat", to: routes.business.settings.whatsapp },
  { label: "Reports", icon: "chart", to: routes.business.reports },
  { label: "QR and share", icon: "qr", to: routes.business.settings.qr },
  { label: "Mitra", icon: "pulse", to: routes.business.mitra.today },
  { label: "Alerts", icon: "bell", to: routes.business.notifications },
  { label: "Bills", icon: "doc", to: routes.business.bills },
];

/**
 * B63 More: the shop's signboard and Switch shop, the tools grid (bookings, customers, offers,
 * WhatsApp, reports, QR, Mitra, alerts, bills), settings (with Your businesses for owners), help,
 * Sign out and Delete my account.
 */
export default function MoreTab() {
  const shopId = useBusinessId();
  const { account } = useAccount();
  const { world } = useSnapshot();
  const shop = shopId ? world.shops[shopId] : undefined;
  const [leaving, setLeaving] = useState(false);
  const plan = !shop ? "" : SYNC_MODE === "demo" ? "Pro, free till 26 Feb" : planLine(shop);

  const settings: { title: string; icon: IconName; sub?: string; to: Href }[] = [
    { title: "Shop profile and hours", icon: "store", to: routes.business.settings.profile },
    { title: "Ordering rules", icon: "sliders", to: routes.business.settings.ordering },
    { title: "Getting paid", icon: "bank", to: routes.business.settings.bank },
    { title: "Staff and roles", icon: "badge", to: routes.business.settings.staff },
    { title: "Phone permissions", icon: "settings", sub: "Order ring, camera and battery", to: routes.business.phonePermissions },
    { title: "Plan and billing", icon: "rupee", sub: plan, to: routes.business.settings.plan },
    // An owner can run more than one business; each new one is checked by the team first.
    ...(account?.role === "owner" ? [{ title: "Your businesses", icon: "plus" as IconName, sub: "Switch, or add another business", to: routes.business.chooseShop }] : []),
    { title: "Help", icon: "help", to: routes.business.help },
  ];

  const leave = async () => {
    setLeaving(true);
    await unregisterPushToken();
    await signOut().catch(() => undefined);
    haptic.success();
    toast("Signed out of this phone", { tone: "ok" });
    router.replace(routes.business.signIn);
  };

  return (
    <Screen pad={[48, 16, 0]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {shop ? <ShopBoard shop={shop} size={13} localSize={14} /> : <Skeleton w={120} h={48} r={8} />}
        <View style={{ flex: 1 }} />
        <Button size="sm" tone="out" onPress={() => router.push(routes.business.chooseShop)} style={{ flexShrink: 0 }}>
          Switch shop
        </Button>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        {TILES.map((t) => (
          <Panel key={t.label} onPress={() => router.push(t.to)} accessibilityLabel={t.label} style={{ width: "31.5%", flexGrow: 1, padding: 12, gap: 8 }}>
            <Icon name={t.icon} size={22} />
            <Text size={14} weight={600} lh={1.3}>
              {t.label}
            </Text>
          </Panel>
        ))}
      </View>
      <Text weight={700} style={{ marginTop: 20 }}>
        Settings
      </Text>
      <View style={{ marginTop: 4 }}>
        {settings.map((s, i) => (
          <Row key={s.title} left={<Icon name={s.icon} size={22} />} title={<Text lh={1.35}>{s.title}</Text>} sub={s.sub || undefined} onPress={() => router.push(s.to)} chevron={false} pad={12} divider={i < settings.length - 1} />
        ))}
      </View>
      <HomeIconRow />
      <Text size={15} style={{ marginTop: 12 }}>
        <Act weight={600} color={color.alert} onPress={() => !leaving && void leave()}>
          {leaving ? "Signing out" : "Sign out"}
        </Act>
      </Text>
      <Text size={14} style={{ marginTop: 16, marginBottom: 8 }}>
        <Act color={color.alert} onPress={() => router.push(routes.business.settings.deleteAccount)}>
          Delete my account
        </Act>
      </Text>
    </Screen>
  );
}

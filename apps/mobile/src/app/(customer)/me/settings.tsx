import { useCallback, useState } from "react";
import { Platform, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Device from "expo-device";
import { Act, Chip, color, Panel, Screen, Switch, Text, toast } from "@/ui";
import { askForNotifications, notificationsAllowed, prefs, registerPushToken, unregisterPushToken, useAccount } from "@/sync";
import { routes } from "@/routes";
import { signOutHere } from "@/screens/customer/account-actions";
import { languageName } from "@/screens/customer/account-data";
import { PageHead, Section } from "@/screens/customer/account-kit";
import { setProfile, useProfile, type LocalProfile } from "@/screens/customer/profile";
import { openSettings } from "@/screens/customer/push-off";
import { HomeIconRow } from "@/screens/home-icon";

type Kind = keyof LocalProfile["settings"];

const NOTIFY: { key: Kind; label: string; sub: string }[] = [
  { key: "updates", label: "Order and booking updates", sub: "Ready, cancelled, refunded" },
  { key: "queue", label: "Clinic queue", sub: "When 2 people are ahead of you" },
  { key: "reminders", label: "Booking reminders", sub: "The evening before" },
];

/** "Pixel 7, Android 15" for this phone (the browser on Expo web). */
function thisPhone() {
  if (Platform.OS === "web") return "This browser";
  return [Device.modelName, Device.osName && Device.osVersion ? `${Device.osName} ${Device.osVersion}` : null].filter(Boolean).join(", ") || "This phone";
}

/** C29 Settings: language (CA03), notifications on this phone (push on or off), and where you're signed in. */
export default function Settings() {
  const { account } = useAccount();
  const { profile } = useProfile();
  const [language, setLanguage] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      void prefs.get("language").then(setLanguage);
    }, [])
  );
  const settings = profile.settings;

  const flip = async (row: (typeof NOTIFY)[number], on: boolean) => {
    if (on && Platform.OS !== "web" && !(await notificationsAllowed()) && !(await askForNotifications())) {
      toast("Notifications are off for VyapaarMate in your phone's settings", { tone: "info", action: { label: "Open settings", onPress: () => void openSettings() }, ms: 6000 });
      return;
    }
    const next = { ...settings, [row.key]: on };
    setProfile({ settings: next });
    toast(`${row.label} ${on ? "on" : "off"}`, { tone: "ok", ms: 1600 });
    // The server sends to this phone while any kind is on.
    if (on) void registerPushToken();
    else if (!next.updates && !next.queue && !next.reminders) void unregisterPushToken();
  };

  return (
    <Screen pad={[48, 16, 0]}>
      <PageHead title="Settings" />
      <Section style={{ marginTop: 12 }}>Language</Section>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
        <View style={{ flex: 1 }}>
          <Text lh={1.35}>{languageName(language)}</Text>
          <Text size={14} muted lh={1.35}>
            Buttons, messages and receipts
          </Text>
        </View>
        <Text>
          <Act onPress={() => router.push(routes.customer.language())} accessibilityLabel="Change language">
            Change
          </Act>
        </Text>
      </View>

      <HomeIconRow />

      <Section style={{ marginTop: 20 }}>Notifications on this phone</Section>
      {NOTIFY.map((row, i) => (
        <View key={row.key} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i === NOTIFY.length - 1 ? 0 : 1, borderBottomColor: color.rule }}>
          <View style={{ flex: 1 }}>
            <Text weight={600} lh={1.35}>
              {row.label}
            </Text>
            <Text size={14} muted lh={1.35}>
              {row.sub}
            </Text>
          </View>
          <Switch on={settings[row.key]} label={row.label} onChange={(on) => void flip(row, on)} />
        </View>
      ))}
      <Panel style={{ padding: 16, marginTop: 12 }}>
        <Text size={14} lh={1.5}>
          Offers are set per shop in <Act onPress={() => router.push(routes.customer.privacy)}>Privacy and consent</Act>
        </Text>
      </Panel>

      <Section style={{ marginTop: 20 }}>Signed in on</Section>
      <View style={{ marginTop: 4, flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
        <View style={{ flex: 1 }}>
          <Text lh={1.35}>This phone</Text>
          <Text size={14} muted lh={1.35}>
            {thisPhone()}
          </Text>
        </View>
        {account ? (
          <>
            <Chip tone="ok">Now</Chip>
            <Text>
              <Act color={color.alert} onPress={() => void signOutHere()}>
                Sign out
              </Act>
            </Text>
          </>
        ) : (
          <Text>
            <Act onPress={() => router.push(routes.customer.signIn)}>Sign in</Act>
          </Text>
        )}
      </View>
    </Screen>
  );
}

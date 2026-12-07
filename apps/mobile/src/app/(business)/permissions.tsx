import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppState, Linking, Platform, View } from "react-native";
import { router } from "expo-router";
import { useCameraPermissions } from "expo-camera";
import { Button, Card, Chip, color, Headline, haptic, Icon, Muted, Screen, Text, toast, type IconName } from "@/ui";
import { askForNotifications, notificationsAllowed } from "@/sync";
import { routes } from "@/routes";
import { onboardingStore } from "@/screens/business/stores";

/**
 * BA04 So you never miss an order: each permission asked on its own, with why. Notifications
 * (the ring, and the lock screen) through src/sync/push, the camera for scanning and item photos,
 * and on Android the battery setting that keeps the app awake in work hours.
 */
export default function Permissions() {
  const [notes, setNotes] = useState<boolean | null>(null);
  const [camera, askCamera] = useCameraPermissions();
  const [battery, setBattery] = useState(false);
  const phone = Platform.OS !== "web";

  const check = useCallback(() => {
    void notificationsAllowed().then(setNotes);
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [check]);

  const allowNotes = async () => {
    if (!phone) {
      toast("Notifications are asked in the phone app", { tone: "info" });
      return;
    }
    const ok = await askForNotifications();
    setNotes(ok);
    if (ok) haptic.success();
    else toast("Notifications are off. Turn them on in the phone's Settings for VyapaarMate Business.", { tone: "info", action: { label: "Settings", onPress: () => void Linking.openSettings() } });
  };

  const allowCamera = async () => {
    const result = await askCamera();
    if (result.granted) haptic.success();
    else if (!result.canAskAgain) toast("The camera is off for VyapaarMate. Turn it on in Settings.", { tone: "info", action: { label: "Settings", onPress: () => void Linking.openSettings() } });
  };

  const finish = () => {
    onboardingStore.set({ permissionsAsked: true });
    router.replace(routes.business.counter);
  };

  return (
    <Screen
      dock={
        <Button size="lg" tone="ink" full onPress={finish} testID="continue">
          Continue
        </Button>
      }
    >
      <Headline size={34} lh={1.05} style={{ marginTop: 12 }}>
        So you never miss an order
      </Headline>
      <Muted size={16} style={{ marginTop: 8 }}>
        Each one is asked separately. Change them later in Settings.
      </Muted>
      <View style={{ gap: 12, marginTop: 16 }}>
        <Ask icon="bell" title="Ring for new orders" text="A ring and a buzz that repeat until someone looks" on={notes === true} onAllow={allowNotes} />
        <Ask icon="lock" title="Show on the lock screen" text="New orders show on the lock screen, so you see them without unlocking the phone" on={notes === true} onAllow={allowNotes} />
        <Ask icon="qr" title="Camera" text="Scan a customer's QR code and take photos of your items" on={Boolean(camera?.granted)} onAllow={allowCamera} />
        <Ask icon="bluetooth" title="Bluetooth printer" text="Only if you print kitchen tickets or bills. You can add it later." right={<Text size={15} weight={600}>Not now</Text>} />
        {Platform.OS === "android" && (
          <Ask
            icon="speaker"
            title="Battery: keep running"
            text="Stops the phone from putting VyapaarMate to sleep during work hours"
            on={battery}
            onAllow={() => {
              setBattery(true);
              void Linking.sendIntent("android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS").catch(() => Linking.openSettings());
            }}
          />
        )}
      </View>
    </Screen>
  );
}

function Ask({ icon, title, text, on, onAllow, right }: { icon: IconName; title: string; text: string; on?: boolean; onAllow?: () => void; right?: ReactNode }) {
  return (
    <Card style={{ padding: 16, flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: color.counter, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text size={17} weight={600} lh={1.3}>
          {title}
        </Text>
        <Text size={15} lh={1.4}>
          {text}
        </Text>
      </View>
      {right ?? (on ? <Chip tone="ok" icon="check">On</Chip> : <Button size="sm" haptic="none" onPress={onAllow} accessibilityLabel={`Allow: ${title}`}>Allow</Button>)}
    </Card>
  );
}

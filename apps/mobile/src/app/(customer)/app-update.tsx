import { Platform } from "react-native";
import * as Linking from "expo-linking";
import { Button, Clay, Headline, Panel, Screen, Text, toast } from "@/ui";
import { API_URL, useUpdateLink } from "@/sync";

// Android opens the Play Store listing; iPhone the website's install page (W07), which links to the App Store.
const STORE = Platform.OS === "android" ? "https://play.google.com/store/apps/details?id=com.pshrinnovex.vyapaarmate" : `${API_URL}/install`;

/**
 * CA10 Update to keep ordering: shown when the server no longer takes this version's orders and
 * payments. Receipts and orders stay readable without updating.
 */
export default function Update() {
  const link = useUpdateLink();
  const store = Platform.OS === "ios" ? "App Store" : "Play Store";
  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={() => void Linking.openURL(link ?? STORE).catch(() => toast(link ? "Open the link from your browser" : `Open the ${store} and update VyapaarMate`, { tone: "info" }))}>
            {link ? "Download the update" : `Update from ${store}`}
          </Button>
          <Text size={13} muted center>
            You can still see your receipts without updating
          </Text>
        </>
      }
    >
      <Clay name="rocket" size={84} style={{ marginTop: 52 }} />
      <Headline size={34} style={{ marginTop: 20 }}>
        Update to keep ordering
      </Headline>
      <Text size={17} style={{ marginTop: 12 }}>
        This version of the app is too old to place orders or payments. The update is free
      </Text>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 20 }}>
        <Text size={14} lh={1.5}>
          Your orders, bookings and saved shops stay as they are
        </Text>
      </Panel>
    </Screen>
  );
}

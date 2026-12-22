import { Linking, Platform, View } from "react-native";
import { router } from "expo-router";
import { Button, color, Headline, Icon, Panel, Screen, Text, toast } from "@/ui";
import { API_URL, APP_VERSION, useUpdateLink } from "@/sync";
import { routes } from "@/routes";

const PACKAGE = "com.pshrinnovex.vyapaarmate.business";

/**
 * BA07 Update to keep taking orders: the server no longer takes orders from this version
 * (useUpdateRequired; the business layout opens this once per launch). Orders on screen are safe.
 */
export default function Update() {
  const link = useUpdateLink();
  const store = () => {
    if (link) return void Linking.openURL(link).catch(() => toast("Open the link from your browser", { tone: "info" }));
    if (Platform.OS === "android") void Linking.openURL(`market://details?id=${PACKAGE}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PACKAGE}`));
    else void Linking.openURL(`${API_URL}/install`);
  };
  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" full onPress={store} testID="update">
            {link ? "Download the update" : Platform.OS === "ios" ? "Update from the App Store" : "Update from Play Store"}
          </Button>
          <Button tone="ghost" full onPress={() => router.replace(routes.business.orders)}>
            See today&apos;s orders
          </Button>
        </>
      }
    >
      <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: color.ink, alignItems: "center", justifyContent: "center", marginTop: 48 }}>
        <Icon name="refresh" size={32} color={color.signal} />
      </View>
      <Headline size={36} lh={1.05} style={{ marginTop: 32 }}>
        Update to keep taking orders
      </Headline>
      <Text size={17} style={{ marginTop: 8 }}>
        This version can&apos;t receive new orders any more. Orders already on your screen are safe.
      </Text>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={15} lh={1.45}>
          This phone has version {APP_VERSION}
        </Text>
      </Panel>
    </Screen>
  );
}

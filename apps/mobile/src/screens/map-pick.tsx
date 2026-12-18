import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { inIndia, type LatLng } from "@shared/geo";
import { locatedScript, mapPageUrl, readMapMessage, type MapPlace, type MapPurpose } from "@shared/map-bridge";
import { API_URL } from "@/sync";
import { Button, color, haptic, Text } from "@/ui";

/** The phone apps show the map through the website's map page, so web, iOS and Android share one map. */
export const mapOnPhone = Platform.OS !== "web";

/** What the app says when it can't hand the map the phone's place, by what the pin is for. */
const LOCATE_WORDS: Record<MapPurpose, { off: string; abroad: string }> = {
  shop: { off: "Location is off for VyapaarMate. Allow it in Settings, or move the map to the shop", abroad: "That place isn't in India. Move the map to the shop instead" },
  here: { off: "Location is off for VyapaarMate. Allow it in Settings, or search your area above", abroad: "That place isn't in India. Search your area above instead" },
};

/**
 * Set the pin on a real map, full screen: the website's /map/pick page, answering with the pin and
 * the place under it as a message (features/map-bridge.ts). Search, drag and the button for where
 * the phone is all live on the page. The page asks the app for the phone's place, which the app reads
 * with the phone's own location, so the page never asks for location itself.
 *
 * `purpose` is what the pin is for: the shop's door (Business app) or where a customer wants shops
 * near (customer app). `onCancel` runs when the person backs out (Cancel, or the back button);
 * `onClose` when the map closes any other way, such as after it failed to open.
 */
export function MapPickModal({
  open,
  onClose,
  onCancel = onClose,
  start,
  address,
  purpose = "shop",
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onCancel?: () => void;
  start: LatLng | null | undefined;
  address?: string;
  purpose?: MapPurpose;
  onPick: (pin: LatLng, place?: MapPlace) => void;
}) {
  const web = useRef<WebView>(null);
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = mapPageUrl(API_URL, start, address, purpose);
  const origin = new URL(url).origin;
  const words = LOCATE_WORDS[purpose];

  const locate = async () => {
    let script: string;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) script = locatedScript(null, words.off);
      else {
        const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const p = { lat: at.coords.latitude, lng: at.coords.longitude };
        script = inIndia(p) ? locatedScript(p) : locatedScript(null, words.abroad);
      }
    } catch {
      script = locatedScript(null, "We couldn't read the location. Turn on location and try again");
    }
    web.current?.injectJavaScript(script);
  };

  const onMessage = (event: WebViewMessageEvent) => {
    const message = readMapMessage(event.nativeEvent.data);
    if (!message) return;
    if (message.event === "locate") void locate();
    else if (message.event === "cancel") onCancel();
    else {
      haptic.success();
      onPick(message.pin, message.place);
      onClose();
    }
  };

  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={failed ? onClose : onCancel} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: color.paper, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        {failed ? (
          <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
            <Text size={20} weight={600}>
              The map didn&apos;t open
            </Text>
            <Text muted lh={1.5}>
              {purpose === "shop" ? "Check the internet and try again, or close it and use the other ways to set the pin" : "Check the internet and try again, or close it and use your location instead"}
            </Text>
            <Button
              full
              onPress={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
            <Button tone="out" full onPress={onClose}>
              Close
            </Button>
          </View>
        ) : (
          <WebView
            key={attempt}
            ref={web}
            source={{ uri: url }}
            onMessage={onMessage}
            originWhitelist={[origin]}
            // The map page stays on the map page; its attribution links open in the browser.
            onShouldStartLoadWithRequest={(request) => {
              if (request.url.startsWith(`${origin}/map/pick`) || request.url === "about:blank") return true;
              if (/^https:\/\//.test(request.url)) void Linking.openURL(request.url);
              return false;
            }}
            setSupportMultipleWindows={false}
            geolocationEnabled={false}
            javaScriptEnabled
            domStorageEnabled
            bounces={false}
            overScrollMode="never"
            startInLoadingState
            renderLoading={() => (
              <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: color.paper }}>
                <ActivityIndicator color={color.ink} />
                <Text muted>Opening the map</Text>
              </View>
            )}
            onError={() => setFailed(true)}
            onHttpError={(e) => e.nativeEvent.statusCode >= 500 && setFailed(true)}
            // Android ends a map page that runs out of memory; without these the whole app closes with it.
            onRenderProcessGone={() => setFailed(true)}
            onContentProcessDidTerminate={() => setFailed(true)}
            style={{ flex: 1, backgroundColor: color.paper }}
          />
        )}
      </View>
    </Modal>
  );
}

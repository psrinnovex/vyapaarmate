import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { inIndia, type LatLng } from "@shared/geo";
import { locatedScript, mapPageUrl, readMapMessage } from "@shared/map-bridge";
import { API_URL } from "@/sync";
import { Button, color, haptic, Text } from "@/ui";

/** The phone apps show the map through the website's map page, so web, iOS and Android share one map. */
export const mapOnPhone = Platform.OS !== "web";

/**
 * Set the pin on a real map: the website's /map/pick page full screen, answering with the pin as a
 * message (features/map-bridge.ts). The page asks the app for the phone's place, which the app reads
 * with the phone's own location, so the page never asks for location itself.
 */
export function MapPickModal({ open, onClose, start, address, onPick }: { open: boolean; onClose: () => void; start: LatLng | null | undefined; address?: string; onPick: (pin: LatLng) => void }) {
  const web = useRef<WebView>(null);
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = mapPageUrl(API_URL, start, address);
  const origin = new URL(url).origin;

  const locate = async () => {
    let script: string;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) script = locatedScript(null, "Location is off for VyapaarMate. Allow it in Settings, or move the map to the shop");
      else {
        const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const p = { lat: at.coords.latitude, lng: at.coords.longitude };
        script = inIndia(p) ? locatedScript(p) : locatedScript(null, "That place isn't in India. Move the map to the shop instead");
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
    else if (message.event === "cancel") onClose();
    else {
      haptic.success();
      onPick(message.pin);
      onClose();
    }
  };

  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: color.paper, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        {failed ? (
          <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
            <Text size={20} weight={600}>
              The map didn&apos;t open
            </Text>
            <Text muted lh={1.5}>
              Check the internet and try again, or close it and use the other ways to set the pin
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
            style={{ flex: 1, backgroundColor: color.paper }}
          />
        )}
      </View>
    </Modal>
  );
}

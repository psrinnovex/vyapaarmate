import { useRef, useState } from "react";
import { Platform, View, type TextInput } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Linking from "expo-linking";
import { router, useIsFocused } from "expo-router";
import { Button, color, Field, haptic, Headline, IconButton, Screen, Sheet, Spinner, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { readScan } from "@/screens/customer/data";

const FRAME = 260;
const CORNER = 52;

/**
 * CA08 Scan (tab): the camera reads the shop's QR at the counter and opens its page (/s/<slug>),
 * or a tracking link opens the order. A payment QR is refused: pay inside the shop's page. The
 * shop code can be typed instead; without the camera the screen says how to allow it.
 */
export default function Scan() {
  const focused = useIsFocused();
  const [permission, ask] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState("");
  const busy = useRef(false);
  const field = useRef<TextInput>(null);

  const open = (raw: string, scanned: boolean) => {
    const target = readScan(raw);
    if (target.kind === "shop" || target.kind === "order") {
      if (scanned) haptic.success();
      setTyping(false);
      setCode("");
      router.push(target.kind === "shop" ? routes.customer.shop(target.slug) : routes.customer.track(target.key));
      return true;
    }
    haptic.warning();
    toast(target.kind === "pay" ? "That QR asks for a payment. Pay only inside the shop's page." : scanned ? "That QR isn't a VyapaarMate shop" : "Type the code on the shop's standee, like sri-sai-tiffins", {
      tone: target.kind === "pay" ? "bad" : "info",
      ms: 4500,
    });
    return false;
  };

  const onScan = ({ data }: { data: string }) => {
    if (busy.current) return;
    busy.current = true;
    open(data, true);
    // One read at a time: wait before reading the next code.
    setTimeout(() => {
      busy.current = false;
    }, 2500);
  };

  const granted = permission?.granted ?? false;
  const blocked = permission && !permission.granted && !permission.canAskAgain;
  const web = Platform.OS === "web";

  return (
    <Screen
      night
      scroll={false}
      pad={[52, 20, 0]}
      dock={
        <>
          <Button tone="out" size="lg" full onPress={() => setTyping(true)}>
            Type the shop code instead
          </Button>
          <Text size={13} muted center>
            Seeing a QR that asks you to pay? Pay only inside the shop&apos;s page, never to a QR stuck elsewhere.
          </Text>
        </>
      }
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <IconButton name="close" label="Close" color={color.paper} onPress={() => router.navigate(routes.customer.home)} style={{ marginLeft: -10 }} />
        {granted && !web ? (
          <IconButton
            name="torch"
            label={torch ? "Turn the torch off" : "Turn the torch on"}
            size={20}
            color={torch ? color.ink : color.paper}
            onPress={() => setTorch(!torch)}
            style={{ borderRadius: 22, backgroundColor: torch ? color.signal : color.nightRule }}
          />
        ) : null}
      </View>
      <Headline size={30} center style={{ marginTop: 40 }}>
        Scan the QR at the counter
      </Headline>
      <Text size={15} muted center style={{ marginTop: 8 }}>
        It opens the shop&apos;s page. No payment happens here.
      </Text>
      <View style={{ width: FRAME, height: FRAME, marginTop: 40, alignSelf: "center", borderRadius: 22, backgroundColor: color.nightRaised, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {granted && focused && !typing ? (
          <CameraView style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onScan} />
        ) : !permission ? (
          <Spinner color={color.paper} />
        ) : !granted ? (
          <View style={{ padding: 24, alignItems: "center", gap: 12 }}>
            <Text size={15} center>
              {blocked ? "The camera is off for VyapaarMate. Turn it on in your phone's settings." : "Allow the camera to scan the shop's QR."}
            </Text>
            <Button tone="ink" size="sm" onPress={() => void (blocked ? Linking.openSettings() : ask())} style={{ alignSelf: "center" }}>
              {blocked ? "Open settings" : "Allow camera"}
            </Button>
          </View>
        ) : null}
        <Corner style={{ left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 22 }} />
        <Corner style={{ right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 22 }} />
        <Corner style={{ left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 22 }} />
        <Corner style={{ right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 22 }} />
        {granted ? <View pointerEvents="none" style={{ position: "absolute", left: 24, right: 24, top: 128, height: 2, backgroundColor: color.signal }} /> : null}
      </View>
      <Sheet open={typing} onClose={() => setTyping(false)} label="Type the shop code" title="Type the shop code">
        <Text size={15} muted>
          It&apos;s on the shop&apos;s QR standee, or the end of its link: vyapaarmate.com/s/sri-sai-tiffins
        </Text>
        <Field
          ref={field}
          label="Shop code or link"
          value={code}
          onChangeText={setCode}
          placeholder="sri-sai-tiffins"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => open(code, false)}
          style={{ marginTop: 16 }}
        />
        <Button size="lg" full disabled={!code.trim()} onPress={() => open(code, false)} style={{ marginTop: 16 }}>
          Open the shop
        </Button>
      </Sheet>
    </Screen>
  );
}

function Corner({ style }: { style: object }) {
  return <View pointerEvents="none" style={[{ position: "absolute", width: CORNER, height: CORNER, borderColor: color.signal }, style]} />;
}

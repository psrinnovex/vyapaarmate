import { useState } from "react";
import { Linking, View } from "react-native";
import * as Location from "expo-location";
import { DEFAULT_REACH_KM, MAX_REACH_KM, mapLinkOf, mapsLink, parsePin, pinFromLink, REACH_CHOICES, reachOf, type LatLng } from "@shared/geo";
import type { MapPlace } from "@shared/map-bridge";
import { API_URL } from "@/sync";
import { Act, Button, color, Field, haptic, Icon, Panel, Seg, Text, toast } from "@/ui";
import { MapPickModal, mapOnPhone } from "@/screens/map-pick";

/**
 * Where the shop is and how far its customers come from (docs/reach.md). Customers discover a shop
 * only within its reach, at most 15 km; the shop's own QR and link open from anywhere.
 */
export function PinCard({ pin, reach, onPin, onReach, address = "" }: { pin: LatLng | null | undefined; reach: number | undefined; onPin: (pin: LatLng, place?: MapPlace) => void; onReach: (km: number) => void; address?: string }) {
  const [busy, setBusy] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState("");
  const [finding, setFinding] = useState(false);
  const km = reachOf({ reachKm: reach ?? DEFAULT_REACH_KM });

  const here = async () => {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        haptic.warning();
        toast("Location is off. Paste a map link instead, or allow location in Settings.", { tone: "info", ms: 5000, action: { label: "Settings", onPress: () => void Linking.openSettings() } });
        return;
      }
      const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const p = parsePin(`${at.coords.latitude}, ${at.coords.longitude}`);
      if (!p) {
        haptic.error();
        toast("That place isn't in India. Stand at the shop and try again.", { tone: "bad" });
        return;
      }
      haptic.success();
      onPin(p);
    } catch {
      haptic.error();
      toast("We couldn't read the location. Turn on location and try again.", { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  const takePin = (p: LatLng) => {
    haptic.success();
    onPin(p);
    setPaste("");
    setPasting(false);
  };
  const applyPaste = () => {
    if (finding) return;
    const p = parsePin(paste);
    if (p) return takePin(p);
    // A short link (maps.app.goo.gl) holds no numbers: the server opens it and reads the place.
    if (!mapLinkOf(paste)) {
      haptic.error();
      toast("Paste a Google Maps link to the shop, or numbers like 16.4995, 80.6564", { tone: "bad", ms: 5000 });
      return;
    }
    setFinding(true);
    pinFromLink(paste, API_URL)
      .then(takePin)
      .catch((error: Error) => {
        haptic.error();
        toast(error.message, { tone: "bad", ms: 6000 });
      })
      .finally(() => setFinding(false));
  };

  return (
    <View style={{ gap: 10 }}>
      <Panel style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Icon name="pin" size={20} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={15} weight={600} color={pin ? color.ink : color.alert}>
            {pin ? "Pin set" : "No pin yet"}
          </Text>
          <Text size={13} muted lh={1.5}>
            {pin ? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : "Customers nearby can't find your shop until you set it"}
          </Text>
        </View>
        {pin && (
          <Text size={15}>
            <Act weight={600} color={color.leaf} onPress={() => (mapOnPhone ? setMapOpen(true) : void Linking.openURL(mapsLink(pin)))}>
              View on map
            </Act>
          </Text>
        )}
      </Panel>
      {mapOnPhone && (
        <Button tone="ink" full onPress={() => setMapOpen(true)}>
          {pin ? "Move the pin on the map" : "Set the pin on the map"}
        </Button>
      )}
      <Button tone="out" full busy={busy} onPress={() => void here()}>
        I&apos;m at the shop now
      </Button>
      {pasting ? (
        <Field
          label="Google Maps link or numbers"
          value={paste}
          onChangeText={setPaste}
          placeholder="16.4995, 80.6564"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={applyPaste}
          hint="In Google Maps, long-press the shop, then share or copy the link"
          post={
            <Button size="sm" tone="ghost" busy={finding} onPress={applyPaste} style={{ marginRight: -12 }}>
              Use
            </Button>
          }
        />
      ) : (
        <Button tone="ghost" full onPress={() => setPasting(true)}>
          Paste a map link
        </Button>
      )}
      <Text weight={600} style={{ marginTop: 6 }}>
        How far customers come from
      </Text>
      <Seg items={REACH_CHOICES.map((k) => `${k} km`)} index={Math.max(0, REACH_CHOICES.findIndex((k) => k === km))} onChange={(i) => onReach(REACH_CHOICES[i])} label="Reach" />
      <Text size={13} muted lh={1.5}>
        Customers within {km} km see your shop. {MAX_REACH_KM} km is the most on VyapaarMate, so pickups stay close. Your QR works from anywhere
      </Text>
      {mapOnPhone && <MapPickModal open={mapOpen} onClose={() => setMapOpen(false)} start={pin} address={address} purpose="shop" onPick={onPin} />}
    </View>
  );
}

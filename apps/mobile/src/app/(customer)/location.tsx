import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Chip, Clay, color, Field, haptic, Headline, Icon, Panel, Screen, Text, toast } from "@/ui";
import { API_URL, prefs, saveHere } from "@/sync";
import { inIndia, MAX_REACH_KM, type LatLng } from "@shared/geo";
import { routes } from "@/routes";
import { goBack } from "@/screens/customer/kit";

/**
 * CA04 See shops near you: asks for location while the app is open, or lets the customer type the
 * area (turned into a place by the phone's own geocoder, else by the areas shops are in). The place
 * stays on the phone; Home and Search show the shops whose reach covers it (docs/reach.md). First
 * run goes on to CA05.
 */
export default function LocationScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState("");
  const [typing, setTyping] = useState(!first);
  const field = useRef<TextInput>(null);
  useEffect(() => {
    void prefs.get("area").then((saved) => saved && setArea(saved));
  }, []);

  const next = () => (first ? router.replace(routes.customer.allowUpdates(true)) : goBack(routes.customer.home));

  const allow = async () => {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        haptic.warning();
        toast("Location is off. Type your area instead.", { tone: "info" });
        setTyping(true);
        setTimeout(() => field.current?.focus(), 120);
        return;
      }
      const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const spot = { lat: at.coords.latitude, lng: at.coords.longitude };
      if (!inIndia(spot)) {
        haptic.warning();
        toast("VyapaarMate works in India for now. Type your area instead.", { tone: "info" });
        setTyping(true);
        return;
      }
      const [place] = await Location.reverseGeocodeAsync(at.coords).catch(() => []);
      const name = [place?.district || place?.subregion || place?.name, place?.city].filter(Boolean).join(", ") || "Your location";
      await saveHere({ ...spot, label: name, at: Date.now(), how: "gps" });
      haptic.success();
      toast(`Showing shops near ${name}`, { tone: "ok" });
      next();
    } catch {
      haptic.error();
      toast("We couldn't find your area. Type it instead.", { tone: "bad" });
      setTyping(true);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const name = area.trim().replace(/\s+/g, " ");
    if (name.length < 3) {
      haptic.error();
      toast("Type your area, like Benz Circle, Vijayawada", { tone: "info" });
      return;
    }
    setBusy(true);
    try {
      const spot = await placeOf(name);
      if (!spot) {
        haptic.error();
        toast("We couldn't find that area. Try the nearest town, or allow location.", { tone: "bad" });
        return;
      }
      await saveHere({ ...spot, label: name, at: Date.now(), how: "area" });
      haptic.success();
      toast(`Showing shops near ${name}`, { tone: "ok" });
      next();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back={!first}
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={() => void allow()} haptic="none">
            Allow location
          </Button>
          <Button tone="ghost" size="lg" full onPress={next}>
            Not now
          </Button>
        </>
      }
    >
      <View style={{ height: 248, marginTop: 8, borderRadius: 16, backgroundColor: color.counter, overflow: "hidden", alignItems: "center", justifyContent: "center" }} accessible={false}>
        <View style={{ position: "absolute", width: 220, height: 220, borderRadius: 110, borderWidth: 1, borderStyle: "dashed", borderColor: "#C4CBC1" }} />
        <View style={{ position: "absolute", width: 120, height: 120, borderRadius: 60, borderWidth: 1, borderStyle: "dashed", borderColor: "#C4CBC1" }} />
        <Clay name="round_pushpin" size={76} style={{ marginTop: -40 }} />
        <Chip style={{ position: "absolute", left: 28, top: 40, backgroundColor: color.paper }}>Sri Sai Tiffins</Chip>
        <Chip style={{ position: "absolute", right: 24, top: 148, backgroundColor: color.paper }}>Fresh Bakes</Chip>
        <Chip style={{ position: "absolute", left: 60, bottom: 28, backgroundColor: color.paper }}>Care Clinic</Chip>
      </View>
      <Headline size={32} style={{ marginTop: 24 }}>
        See shops near you
      </Headline>
      <Text style={{ marginTop: 8 }}>Each shop serves customers within {MAX_REACH_KM} km or less, so we show the ones that reach you. Your location is used only while the app is open and stays on this phone.</Text>
      <Panel style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 16, flexDirection: "row", gap: 12 }}>
        <Icon name="info" size={18} style={{ marginTop: 2 }} />
        <Text size={14} lh={1.5} style={{ flex: 1 }}>
          You can skip this and type your area instead, or scan the QR at any counter
        </Text>
      </Panel>
      {typing && (
        <Field
          ref={field}
          label="Your area"
          value={area}
          onChangeText={setArea}
          placeholder="Benz Circle, Vijayawada"
          autoComplete="postal-address-locality"
          textContentType="sublocality"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          post={
            area.trim() ? (
              <Button size="sm" tone="ghost" onPress={() => void save()} style={{ marginRight: -12 }}>
                Save
              </Button>
            ) : undefined
          }
          style={{ marginTop: 16 }}
        />
      )}
    </Screen>
  );
}

/** A typed area as a place: the phone's geocoder first, then the areas shops on VyapaarMate are in. */
async function placeOf(name: string): Promise<LatLng | null> {
  try {
    const found = await Location.geocodeAsync(`${name}, India`);
    const hit = found.map((f) => ({ lat: f.latitude, lng: f.longitude })).find(inIndia);
    if (hit) return hit;
  } catch {
    // No geocoder on this phone: ask VyapaarMate below.
  }
  try {
    const r = await fetch(`${API_URL}/api/v2/areas?q=${encodeURIComponent(name.split(",")[0].trim())}`);
    const body = (await r.json()) as { areas?: { lat: number; lng: number }[] };
    const first = body.areas?.[0];
    return first && inIndia(first) ? { lat: first.lat, lng: first.lng } : null;
  } catch {
    return null;
  }
}

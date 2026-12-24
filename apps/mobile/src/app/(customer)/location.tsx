import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { Act, Button, Chip, Clay, color, Field, haptic, Headline, Icon, Panel, Screen, Text, toast } from "@/ui";
import { API_URL, prefs, saveHere, SYNC_MODE, useHere, usePlatform } from "@/sync";
import { openIn } from "@shared/cities";
import { inIndia, MAX_REACH_KM, type LatLng } from "@shared/geo";
import { areaName, type MapPlace } from "@shared/map-bridge";
import { routes } from "@/routes";
import { goBack } from "@/screens/customer/kit";
import { MapPickModal, mapOnPhone } from "@/screens/map-pick";

/**
 * CA04 See shops near you: a full-screen map where the customer drags the pin onto their place or
 * searches an address (the website's map page, src/screens/map-pick.tsx). On the first run it opens
 * from here, at where the phone is; changing the area later opens the map straight away, at the
 * place set before. The phone's location alone, or a typed area, still work without the map. The
 * place stays on the phone; Home and Search show the shops whose reach covers it (docs/reach.md).
 * First run goes on to CA05.
 */
export default function LocationScreen() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState("");
  const [typing, setTyping] = useState(!first && !mapOnPhone);
  const [mapOpen, setMapOpen] = useState(false);
  const opened = useRef(false);
  const field = useRef<TextInput>(null);
  useEffect(() => {
    void prefs.get("area").then((saved) => saved && setArea(saved));
  }, []);
  // Changing the area opens the map at once, at the place set before (read from the phone first).
  useEffect(() => {
    if (first || !mapOnPhone || here === undefined || opened.current) return;
    opened.current = true;
    setMapOpen(true);
  }, [first, here]);

  const { served } = usePlatform();
  /** Where we aren't open yet, Home says so itself (src/screens/soon-street.tsx). */
  const say = (spot: LatLng, name: string) => {
    if (SYNC_MODE !== "remote" || openIn(served, spot)) toast(`Showing shops near ${name}`, { tone: "ok" });
  };
  const next = () => (first ? router.replace(routes.customer.allowUpdates(true)) : goBack(routes.customer.home));

  const pinned = async (pin: LatLng, place?: MapPlace) => {
    const name = areaName(place) || (await nameNear(pin)) || "The pinned place";
    await saveHere({ ...pin, label: name, at: Date.now(), how: "map" });
    say(pin, name);
    next();
  };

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
      const name = (await nameNear(spot)) || "Your location";
      await saveHere({ ...spot, label: name, at: Date.now(), how: "gps" });
      haptic.success();
      say(spot, name);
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
      toast("Type your area, like Indiranagar, Bengaluru", { tone: "info" });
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
      say(spot, name);
      next();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back={!first}
      dock={
        mapOnPhone ? (
          <>
            <Button size="lg" full onPress={() => setMapOpen(true)} testID="choose-on-map">
              Choose on the map
            </Button>
            <Button tone="out" size="lg" full busy={busy} onPress={() => void allow()} haptic="none">
              Use my location
            </Button>
            {first && (
              <Button tone="ghost" size="lg" full onPress={next}>
                Not now
              </Button>
            )}
          </>
        ) : (
          <>
            <Button size="lg" full busy={busy} onPress={() => void allow()} haptic="none">
              Allow location
            </Button>
            <Button tone="ghost" size="lg" full onPress={next}>
              Not now
            </Button>
          </>
        )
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
      <Text style={{ marginTop: 8 }}>
        {mapOnPhone
          ? `Put the pin on your street, or search your address on the map. Each shop serves customers within ${MAX_REACH_KM} km or less, so we show the ones that reach you. Your place stays on this phone.`
          : `Each shop serves customers within ${MAX_REACH_KM} km or less, so we show the ones that reach you. Your location is used only while the app is open and stays on this phone.`}
      </Text>
      <Panel style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 16, flexDirection: "row", gap: 12 }}>
        <Icon name="info" size={18} style={{ marginTop: 2 }} />
        <Text size={14} lh={1.5} style={{ flex: 1 }}>
          {mapOnPhone && !typing ? (
            <>
              You can also{" "}
              <Act
                weight={600}
                color={color.leaf}
                onPress={() => {
                  setTyping(true);
                  setTimeout(() => field.current?.focus(), 120);
                }}
              >
                type your area
              </Act>
              , or scan the QR at any counter
            </>
          ) : (
            "You can skip this and type your area instead, or scan the QR at any counter"
          )}
        </Text>
      </Panel>
      {typing && (
        <Field
          ref={field}
          label="Your area"
          value={area}
          onChangeText={setArea}
          placeholder="Indiranagar, Bengaluru"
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
      {mapOnPhone && (
        <MapPickModal
          open={mapOpen}
          purpose="here"
          start={here}
          onPick={(pin, place) => void pinned(pin, place)}
          onClose={() => setMapOpen(false)}
          // Backing out of a change of area goes back to where it was asked; the first run stays here.
          onCancel={() => {
            setMapOpen(false);
            if (!first) goBack(routes.customer.home);
          }}
        />
      )}
    </Screen>
  );
}

/** A short name for a place from the phone's own geocoder: its area and town. */
async function nameNear(p: LatLng): Promise<string> {
  const [place] = await Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng }).catch(() => []);
  return [place?.district || place?.subregion || place?.name, place?.city].filter(Boolean).join(", ");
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

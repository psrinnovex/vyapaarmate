import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { roundNear, type Place } from "@shared/geo";
import { api, useAccount, type Here } from "@/sync";
import { routes } from "@/routes";
import { Button, Muted } from "@/ui";
import { QuietStreet, SoonStreet } from "@/screens/soon-street";
import { keepForWaitingList } from "@/screens/waiting-list";

/** In place of the shops where VyapaarMate isn't open yet: their town, and leaving their number for when it is. */
export function SoonHere({ here }: { here: Here }) {
  const { account } = useAccount();
  const [near, setNear] = useState<Place | null>(null);
  // The town and PIN code of the same ~1 km square the shop search uses, never the exact place.
  useEffect(() => {
    let live = true;
    const spot = roundNear(here);
    api<{ place: Place | null }>(`/api/v2/geo/place?at=${spot.lat.toFixed(4)},${spot.lng.toFixed(4)}`)
      .then(({ place }) => live && setNear(place))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [here]);
  const town = here.how === "gps" ? [near?.area, near?.city].filter(Boolean).join(", ") || here.label : here.label;
  const tell = () => {
    keepForWaitingList({ name: account?.name ?? "", phone: account?.phone ?? "", email: account?.email ?? "", town: town.split(", ").slice(0, 2).join(", "), pin: near?.pincode ?? "" });
    router.push(routes.customer.waitingList);
  };
  return (
    <View style={{ marginTop: 16 }}>
      <SoonStreet who="customer" place={town}>
        <Button size="lg" full onPress={tell} testID="tell-me">
          Tell me when you open here
        </Button>
        <Button size="lg" tone="out" full onPress={() => router.push(routes.customer.location)}>
          Choose another area
        </Button>
        <Muted size={14} style={{ marginTop: 4 }}>
          A shop&apos;s own link or QR opens from anywhere
        </Muted>
      </SoonStreet>
    </View>
  );
}

/** In place of the shops where we are open and none reaches them yet, or before they choose an area. */
export function NoShops({ here }: { here: Here | null }) {
  return (
    <View style={{ marginTop: 16 }}>
      <QuietStreet why={here ? "none" : "where"} place={here?.label ?? ""}>
        <Button size="lg" full onPress={() => router.push(routes.customer.location)} testID="choose-area">
          {here ? "Choose another area" : "Choose your area"}
        </Button>
        <Button size="lg" tone="out" full onPress={() => router.push(routes.customer.scan)} testID="scan-shop">
          Scan a shop&apos;s QR
        </Button>
      </QuietStreet>
    </View>
  );
}

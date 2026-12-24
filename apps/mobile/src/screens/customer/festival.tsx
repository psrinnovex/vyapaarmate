import { View } from "react-native";
import { router } from "expo-router";
import { shopsOnStreet } from "@shared/festival-street";
import { closedLine, festivalFor, festivalTitle, SEE_KIND } from "@shared/festivals";
import { istStart } from "@shared/platform";
import { closedOn, type Shop } from "@shared/sync/model";
import { Button, Panel, Text } from "@/ui";
import { usePlatform } from "@/sync";
import { routes } from "@/routes";
import { FestivalScene } from "@/screens/festival-scene";

/** The festival on now, on Home: the street near them on its day, the team's line, who is closed, and the kind of shop to look at. */
export function FestivalCard({ shops, now }: { shops: Shop[]; now: number }) {
  const festival = festivalFor("customer", now, usePlatform());
  if (!festival?.customers) return null;
  const { text, kind } = festival.customers;
  // The street is the festival's own day, and today once that is over.
  const today = istStart(now);
  const day = Math.max(festival.day, today);
  const closed = closedLine(shops.filter((s) => closedOn(s, day)).map((s) => s.name), day === today);
  const see = kind && shops.some((s) => s.kind === kind) ? kind : null;
  return (
    <Panel style={{ marginTop: 14, padding: 0, overflow: "hidden" }}>
      <FestivalScene art={festival.art} title={festivalTitle(festival, now)} text={text} shops={shopsOnStreet(shops, day, kind)} onShop={(id) => router.push(routes.customer.shop(shops.find((s) => s.id === id)!.slug))} />
      {(closed || see) && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 10, paddingHorizontal: 16 }}>
          {closed !== "" && (
            <Text size={14} lh={1.4} style={{ flex: 1 }}>
              {closed}
            </Text>
          )}
          {see && (
            <Button size="sm" tone="out" style={closed ? undefined : { flex: 1 }} onPress={() => router.push(routes.customer.search(see === "kitchen" ? "tiffin" : see))}>
              {SEE_KIND[see]}
            </Button>
          )}
        </View>
      )}
    </Panel>
  );
}

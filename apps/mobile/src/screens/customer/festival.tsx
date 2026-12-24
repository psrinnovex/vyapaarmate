import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { artPath, closedLine, festivalFor, festivalTitle, SEE_KIND } from "@shared/festivals";
import { istStart } from "@shared/platform";
import { closedOn, type Shop } from "@shared/sync/model";
import { Button, Headline, Muted, Panel, Text } from "@/ui";
import { API_URL, usePlatform } from "@/sync";
import { routes } from "@/routes";

/** The festival on now, on Home: its day, the team's line, which shops here are closed, and the kind of shop to look at. */
export function FestivalCard({ shops, now }: { shops: Shop[]; now: number }) {
  const festival = festivalFor("customer", now, usePlatform());
  const [noPicture, setNoPicture] = useState(false);
  if (!festival?.customers) return null;
  const { text, kind } = festival.customers;
  const today = istStart(now);
  const closed = festival.day >= today ? closedLine(shops.filter((s) => closedOn(s, festival.day)).map((s) => s.name), festival.day === today) : "";
  return (
    <Panel style={{ marginTop: 14, paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", gap: 12, alignItems: "center" }}>
      {!noPicture && <Image source={{ uri: `${API_URL}${artPath(festival.art)}` }} onError={() => setNoPicture(true)} style={{ width: 56, height: 56 }} contentFit="contain" accessible={false} />}
      <View style={{ flex: 1 }}>
        <Headline size={20}>{festivalTitle(festival, now)}</Headline>
        <Text size={14} lh={1.45} style={{ marginTop: 4 }}>
          {text}
        </Text>
        {closed ? (
          <Muted size={13} lh={1.45} style={{ marginTop: 4 }}>
            {closed}
          </Muted>
        ) : null}
        {kind && shops.some((s) => s.kind === kind) ? (
          <Button size="sm" tone="out" onPress={() => router.push(routes.customer.search(kind === "kitchen" ? "tiffin" : kind))} style={{ marginTop: 10, alignSelf: "flex-start" }}>
            {SEE_KIND[kind]}
          </Button>
        ) : null}
      </View>
    </Panel>
  );
}

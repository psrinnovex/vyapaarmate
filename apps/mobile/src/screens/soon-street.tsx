import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { cityWords, SOON_LINE, SOON_SHOPS, SOON_STREET, SOON_TITLE } from "@shared/cities";
import { SHOP_SHAPE, shopPicture, SHUTTER, shutterPicture, SIGN, STREET_SHAPE, streetPicture } from "@shared/festival-street";
import type { ShopKind } from "@shared/sync/model";
import { usePlatform } from "@/sync";
import { Card, Headline, Muted, ShopBoard, Text } from "@/ui";
import { at, share } from "./festival-scene";

/** "Open now Bengaluru". */
export function OpenCities() {
  return (
    <Text size={15}>
      <Muted size={15}>Open now </Muted>
      <Text size={15} weight={600}>
        {cityWords(usePlatform().served)}
      </Text>
    </Text>
  );
}

/**
 * Where VyapaarMate isn't open yet, as on the website (ui/soon-street.tsx): the street with its shutters
 * down and one going up, the town on the signboard, and what they can do. An owner sees their own shop on it.
 */
export function SoonStreet({ who, place, shop, children }: { who: "shop" | "customer"; place: string; shop?: { name: string; kind: ShopKind }; children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const row = shop ? [shop, ...SOON_SHOPS.filter((one) => one.kind !== shop.kind)] : SOON_SHOPS;
  const ajar = shop ? 0 : 1;
  const tall = Math.max(288, width / STREET_SHAPE);
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: 288, overflow: "hidden", backgroundColor: "#A8D8FB" }}>
        {/* The stretch of street whose clouds stay clear of the words. */}
        <Image source={at(streetPicture(SOON_STREET))} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: tall }} contentFit="cover" contentPosition={{ bottom: 0, left: -235 }} accessible={false} />
        <View style={{ marginTop: 24, marginHorizontal: 16, marginBottom: 176, gap: 12 }}>
          {place !== "" && <ShopBoard name={place} size={15} style={{ maxWidth: "100%" }} />}
          <Headline size={28} color="#000">
            {SOON_TITLE}
          </Headline>
        </View>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: "absolute", left: 16, bottom: tall * 0.07 - 4, flexDirection: "row", gap: 4 }}>
          {row.map((one, i) => (
            <View key={one.kind} style={{ width: 100, aspectRatio: SHOP_SHAPE }}>
              <Image source={at(shopPicture(one.kind, "day"))} style={{ width: "100%", height: "100%" }} />
              <View style={[share(SHUTTER), { overflow: "hidden" }]}>
                <Image source={at(shutterPicture("day"))} style={{ position: "absolute", left: 0, right: 0, top: i === ajar ? "-46%" : 0, height: "100%" }} contentFit="fill" />
              </View>
              <View style={[share(SIGN), { alignItems: "center", justifyContent: "center" }]}>
                <Text variant="num" size={12} lh={1.2} weight={600} color="#fff" numberOfLines={1} maxFontSizeMultiplier={1}>
                  {one.name}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={{ padding: 16, gap: 16 }}>
        <Text lh={1.5}>{SOON_LINE[who]}</Text>
        <OpenCities />
        <View style={{ gap: 8 }}>{children}</View>
      </View>
    </Card>
  );
}

import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { areaLabel, QUIET, SOON_LINE, SOON_SHOPS, SOON_STREET, SOON_TITLE } from "@shared/areas";
import { SHOP_SHAPE, shopPicture, SHUTTER, shutterPicture, SIGN, STREET_SHAPE, streetPicture } from "@shared/festival-street";
import type { ShopKind } from "@shared/sync/model";
import { usePlatform } from "@/sync";
import { Card, Headline, Muted, ShopBoard, Text } from "@/ui";
import { at, share, useSceneClock } from "./festival-scene";
import { ShopPins, StreetPerson } from "./street-person";

/** "Open now HSR Layout, Bengaluru". */
export function OpenAreas() {
  return (
    <Text size={15}>
      <Muted size={15}>Open now </Muted>
      <Text size={15} weight={600}>
        {areaLabel(usePlatform().served)}
      </Text>
    </Text>
  );
}

/** The street under the words, moving by one clock while its page is in front. */
function Scene({ place, title, children }: { place: string; title: string; children: (clock: SharedValue<number>, width: number, tall: number) => ReactNode }) {
  const [width, setWidth] = useState(0);
  const { clock } = useSceneClock();
  const tall = Math.max(288, width / STREET_SHAPE);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: 288, overflow: "hidden", backgroundColor: "#A8D8FB" }}>
      {/* The stretch of street whose clouds stay clear of the words. */}
      <Image source={at(streetPicture(SOON_STREET))} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: tall }} contentFit="cover" contentPosition={{ bottom: 0, left: -235 }} accessible={false} />
      <View style={{ marginTop: 24, marginHorizontal: 16, marginBottom: 176, gap: 12 }}>
        {place !== "" && <ShopBoard name={place} size={15} style={{ maxWidth: "100%" }} />}
        <Headline size={28} color="#000">
          {title}
        </Headline>
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
        {children(clock, width, tall)}
      </View>
    </View>
  );
}

/**
 * Where VyapaarMate isn't open yet, as on the website (ui/soon-street.tsx): the street with its shutters
 * down, the shopkeeper waving beside the one that is going up, the area on the signboard, and what they can
 * do. An owner sees their own shop on it.
 */
export function SoonStreet({ who, place, shop, children }: { who: "shop" | "customer"; place: string; shop?: { name: string; kind: ShopKind }; children: ReactNode }) {
  const row = shop ? [shop, ...SOON_SHOPS.filter((one) => one.kind !== shop.kind)] : SOON_SHOPS;
  const ajar = shop ? 0 : 1;
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Scene place={place} title={SOON_TITLE}>
        {(clock, _width, tall) => (
          <>
            <View style={{ position: "absolute", left: 16, bottom: tall * 0.07 - 4, flexDirection: "row", gap: 4 }}>
              {row.map((one, i) => (
                <View key={one.kind} style={{ width: 100, aspectRatio: SHOP_SHAPE }}>
                  <Image source={at(shopPicture(one.kind, "day"))} style={{ width: "100%", height: "100%" }} />
                  <View style={[share(SHUTTER), { overflow: "hidden" }]}>
                    <Shutter ajar={i === ajar} clock={clock} />
                  </View>
                  <View style={[share(SIGN), { alignItems: "center", justifyContent: "center" }]}>
                    <Text variant="num" size={12} lh={1.2} weight={600} color="#fff" numberOfLines={1} maxFontSizeMultiplier={1}>
                      {one.name}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
            {/* Closer than the shops, so taller than them. */}
            <View style={{ position: "absolute", right: 8, bottom: 4 }}>
              <StreetPerson who="keeper" clock={clock} />
            </View>
          </>
        )}
      </Scene>
      <View style={{ padding: 16, gap: 16 }}>
        <Text lh={1.5}>{SOON_LINE[who]}</Text>
        <OpenAreas />
        <View style={{ gap: 8 }}>{children}</View>
      </View>
    </Card>
  );
}

/** A shutter on that street, 42 pixels tall: down, or about to open. */
function Shutter({ ajar, clock }: { ajar: boolean; clock: SharedValue<number> }) {
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: ajar ? -19.5 + Math.cos(clock.value * 1.31) * 3 : 0 }] }));
  return (
    <Animated.View style={[{ width: "100%", height: "100%" }, up]}>
      <Image source={at(shutterPicture("day"))} style={{ width: "100%", height: "100%" }} contentFit="fill" />
    </Animated.View>
  );
}

/**
 * Where we are open and no shop reaches the customer yet, or before they say where they are: someone looking
 * around, and pins where shops will be.
 */
export function QuietStreet({ why, place, children }: { why: keyof typeof QUIET; place: string; children: ReactNode }) {
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Scene place={place} title={QUIET[why].title}>
        {(clock, width) => (
          <>
            {width > 0 && <ShopPins clock={clock} width={width} />}
            <View style={{ position: "absolute", right: 8, bottom: 4 }}>
              <StreetPerson who="seeker" clock={clock} />
            </View>
          </>
        )}
      </Scene>
      <View style={{ padding: 16, gap: 16 }}>
        <Text lh={1.5}>{QUIET[why].line}</Text>
        <View style={{ gap: 8 }}>{children}</View>
      </View>
    </Card>
  );
}

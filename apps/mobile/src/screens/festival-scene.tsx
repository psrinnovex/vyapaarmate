import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useIsFocused } from "expo-router";
import Animated, { interpolate, useAnimatedStyle, useFrameCallback, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { hangPictures, piecePicture, piecesOf, sceneOf, SHOP_SHAPE, shopPicture, SHUTTER, shutterPicture, SIGN, STREET_SHAPE, streetPicture, STRIP_SHADE, type Piece, type Scene, type StreetShop } from "@shared/festival-street";
import { artPath, type ReadyArt } from "@shared/festivals";
import { Headline, light, motion, night, Text, ThemeContext, useReduceMotion } from "@/ui";
import { API_URL } from "@/sync";

export const at = (path: string) => ({ uri: `${API_URL}${path}` });
const DRAPE = 140;
export const share = (box: { left: number; top: number; width: number; height: number }) => ({ position: "absolute", left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }) as const;

/** One clock that moves a whole scene, in seconds. It runs only while the page is in front, and stays at 0 when the phone asks for less motion. */
export function useSceneClock(rest = false) {
  const front = useIsFocused();
  const still = useReduceMotion();
  const clock = useSharedValue(0);
  const ticking = useFrameCallback((frame) => {
    clock.value += (frame.timeSincePreviousFrame ?? 0) / 1000;
  }, false);
  const runs = front && !still && !rest;
  useEffect(() => {
    ticking.setActive(runs);
    return () => ticking.setActive(false);
  }, [runs, ticking]);
  return { clock, still };
}

/**
 * A festival over the street of shops near someone, as on the website (ui/festival-scene.tsx,
 * features/festival-street.ts): real names on the signs, and a shutter down on each shop that is closed
 * that day. It moves only while its page is in front, and is a still picture when the phone asks for less motion.
 */
export function FestivalScene({ art, title, text, shops, strip = false, onShop, children }: { art: ReadyArt; title: string; text: string; shops: StreetShop[]; strip?: boolean; onShop?: (id: string) => void; children?: ReactNode }) {
  const scene = sceneOf(art);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  // Without its picture, from a phone that is offline, only the words show.
  const [bare, setBare] = useState(false);
  const { clock, still } = useSceneClock(bare);

  // The picture keeps its height at the bottom. A longer title or line makes the scene taller, and that part is sky.
  const least = strip ? 176 : 288;
  const tall = Math.max(least, width / STREET_SHAPE);
  return (
    <View onLayout={(e) => setSize({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })} style={{ minHeight: least, overflow: "hidden", backgroundColor: scene.sky[0] }}>
      <Image source={at(streetPicture(art))} onError={() => setBare(true)} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: tall }} contentFit="cover" contentPosition="bottom" accessible={false} />
      {strip && !bare && (
        <Svg width="100%" height="100%" style={{ position: "absolute", left: 0, top: 0 }}>
          <Defs>
            <LinearGradient id={`shade-${art}`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset={STRIP_SHADE.until} stopColor={scene.sky[0]} stopOpacity={STRIP_SHADE.much} />
              <Stop offset={1} stopColor={scene.sky[0]} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#shade-${art})`} />
        </Svg>
      )}
      {!bare && width > 0 && (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {piecesOf(scene, strip ? 0.5 : 1).map((piece, i) => (
            <Moving key={i} piece={piece} move={scene.move} clock={clock} still={still} width={width} height={height} />
          ))}
          <Hang hang={scene.hang} clock={clock} width={width} />
          {!strip && <Floating art={art} clock={clock} />}
        </View>
      )}
      <View style={{ marginLeft: 16, marginTop: 44, marginRight: strip ? 120 : 100, marginBottom: strip ? 12 : bare ? 16 : 172 }}>
        <ThemeContext.Provider value={scene.light === "day" ? light : night}>
          <Headline size={strip ? 20 : 22}>{title}</Headline>
          <Text size={14} lh={1.4} weight={500} style={{ marginTop: 6 }}>
            {text}
          </Text>
          {children}
        </ThemeContext.Provider>
      </View>
      {!bare && shops.length > 0 && (
        <ScrollView horizontal scrollEnabled={!strip} showsHorizontalScrollIndicator={false} style={{ position: "absolute", left: strip ? undefined : 0, right: 0, bottom: tall * 0.07 - 4 }} contentContainerStyle={{ gap: 4, paddingLeft: strip ? 0 : 16, paddingRight: strip ? 12 : 16 }}>
          {shops.map((shop, i) => (
            <Shopfront key={shop.id} shop={shop} scene={scene} order={i} still={still} onPress={onShop && (() => onShop(shop.id))} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Shopfront({ shop, scene, order, still, onPress }: { shop: StreetShop; scene: Scene; order: number; still: boolean; onPress?: () => void }) {
  // Every shutter starts down; the open shops roll theirs up.
  const up = useSharedValue(0);
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const to = shop.closed ? 0 : 1;
    up.value = still ? to : withDelay(shop.closed ? 0 : 200 + order * 90, withTiming(to, { duration: motion.t4, easing: motion.ease }));
  }, [shop.closed, order, still, up]);
  const rolled = useAnimatedStyle(() => ({ transform: [{ translateY: -up.value * tall * 1.02 }] }));
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : "image"} accessibilityLabel={shop.closed ? `${shop.name}, closed` : shop.name} style={{ width: 100, aspectRatio: SHOP_SHAPE }}>
      <Image source={at(shopPicture(shop.kind, scene.light))} style={{ width: "100%", height: "100%" }} accessible={false} />
      <View style={[share(SHUTTER), { overflow: "hidden" }]} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
        <Animated.View style={[{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }, rolled]}>
          <Image source={at(shutterPicture(scene.light))} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} contentFit="fill" accessible={false} />
          {shop.closed && (
            <View style={{ backgroundColor: "#000", borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Text size={12} lh={1} weight={600} color="#fff">
                Closed
              </Text>
            </View>
          )}
        </Animated.View>
      </View>
      <View style={[share(SIGN), { alignItems: "center", justifyContent: "center" }]}>
        <Text variant="num" size={12} lh={1.2} weight={600} color="#fff" numberOfLines={1}>
          {shop.name}
        </Text>
      </View>
      {scene.row && <Image source={at(piecePicture(scene.row))} style={{ position: "absolute", right: -15, bottom: 0, width: 26, height: 26, zIndex: 1 }} accessible={false} />}
    </Pressable>
  );
}

/**
 * Faint behind the words, clear beside them. It stays out here with its own "worklet": the React Compiler
 * lifts a function written inside the style below out of it, and the app then crashes on a phone.
 */
function clear(at: number) {
  "worklet";
  return interpolate(at, [0.52, 0.74], [0.3, 1], "clamp");
}

/** One piece in the air, moving as in ui/festival-scene.css. */
function Moving({ piece, move, clock, still, width, height }: { piece: Piece; move: Scene["move"]; clock: SharedValue<number>; still: boolean; width: number; height: number }) {
  const { x, y, size, lasts, into, sway, turn } = piece;
  const kite = piece.picture.includes("/kite");
  const style = useAnimatedStyle(() => {
    const seen = clear(x);
    if (still) return { opacity: seen, transform: [] };
    const long = move === "fly" && !kite ? lasts * 3 : lasts;
    const round = (clock.value + into) / long;
    const p = round % 1;
    // There and back, eased at both ends.
    const swing = 0.5 - Math.cos(round * Math.PI) / 2;
    if (move === "fall") return { opacity: seen, transform: [{ translateX: Math.sin(p * Math.PI * 2) * sway }, { translateY: (p * 2 - 1) * height }, { rotate: `${p * turn}deg` }] };
    if (move === "rise") return { opacity: seen, transform: [{ translateX: Math.sin(p * Math.PI * 2) * sway }, { translateY: (1 - p * 2) * height }, { rotate: "0deg" }] };
    if (move === "twinkle") return { opacity: (0.15 + swing * 0.85) * seen, transform: [{ scale: 0.55 + swing * 0.45 }] };
    if (move === "burst") return { opacity: interpolate(p, [0, 0.08, 0.45, 0.7, 1], [0, 1, 1, 0, 0]), transform: [{ scale: interpolate(p, [0, 0.2, 0.45, 1], [0.08, 0.72, 0.94, 1]) }] };
    if (move === "puff") return { opacity: interpolate(p, [0, 0.12, 0.55, 0.9, 1], [0, 0.92, 0.7, 0, 0]), transform: [{ translateX: p * sway }, { translateY: -p * 12 }, { scale: interpolate(p, [0, 0.55, 1], [0.25, 1.02, 1.18]) }] };
    if (kite) return { opacity: 1, transform: [{ translateX: -8 + swing * 18 }, { translateY: 6 - swing * 16 }, { rotate: `${-9 + swing * 17}deg` }] };
    return { opacity: clear(x + 0.6 - p * 1.65), transform: [{ translateX: (0.6 - p * 1.65) * width }, { translateY: Math.sin(p * Math.PI * 4) * 11 }, { rotate: `${Math.sin(p * Math.PI * 4) * 5}deg` }] };
  });
  const middle = move === "burst" || move === "puff" ? size * 0.35 : 0;
  return (
    <Animated.View style={[{ position: "absolute", left: x * width - middle, top: y * height - middle, width: size, height: size }, style]}>
      {kite && <View style={{ position: "absolute", left: "42%", top: "88%", width: 1, height: 120, backgroundColor: "rgba(255,255,255,.75)", transform: [{ rotate: "14deg" }], transformOrigin: "0 0" }} />}
      <Image source={at(piece.picture)} style={{ width: "100%", height: "100%" }} accessible={false} />
    </Animated.View>
  );
}

function Hang({ hang, clock, width }: { hang: Scene["hang"]; clock: SharedValue<number>; width: number }) {
  const sway = useAnimatedStyle(() => ({ transform: [{ scaleY: 1 + Math.sin(clock.value * 0.63) * 0.03 }] }));
  const other = useAnimatedStyle(() => ({ opacity: clock.value % 2.4 < 1.2 ? 1 : 0 }));
  const drapes = Math.ceil(width / DRAPE / 2) * 2 + 1;
  return (
    <Animated.View style={[{ position: "absolute", top: 0, left: (width - drapes * DRAPE) / 2, height: 44, transformOrigin: "50% 0" }, sway]}>
      {hangPictures(hang).map((picture, layer) => (
        <Animated.View key={picture} style={[{ flexDirection: "row" }, layer ? [{ position: "absolute", left: 0, top: 0 }, other] : null]}>
          {Array.from({ length: drapes }, (_, i) => (
            <Image key={i} source={at(picture)} style={{ width: DRAPE, height: (DRAPE * 188) / 600 }} accessible={false} />
          ))}
        </Animated.View>
      ))}
    </Animated.View>
  );
}

function Floating({ art, clock }: { art: ReadyArt; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: Math.cos(clock.value * 0.68) * 4 }, { rotate: `${-Math.cos(clock.value * 0.68) * 2}deg` }] }));
  return (
    <Animated.View style={[{ position: "absolute", right: 12, top: 44, width: 84, height: 84 }, style]}>
      <Image source={at(artPath(art))} style={{ width: "100%", height: "100%" }} contentFit="contain" accessible={false} />
    </Animated.View>
  );
}

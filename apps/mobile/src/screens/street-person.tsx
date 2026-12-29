import { View } from "react-native";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { JOINTS, PERSON_SHAPE, personPicture, PINS, ROUNDS, type Layer, type Person } from "@shared/street-people";
import { piecePicture } from "@shared/festival-street";
import { at } from "./festival-scene";

/*
 * The clay people of the street (features/street-people.ts), moving as in ui/soon-street.css. The functions
 * of time stay out here with their own "worklet": the React Compiler lifts a function written inside a style
 * out of it, and the app then crashes on a phone.
 */

/** From 0 to 1 and eased at both ends, while `t` goes from `from` to `to`. */
function eased(t: number, from: number, to: number) {
  "worklet";
  const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return p * p * (3 - 2 * p);
}
/** Three waves in the first half of a round, then a rest. In degrees. */
function wave(seconds: number) {
  "worklet";
  const p = (seconds % ROUNDS.wave) / ROUNDS.wave;
  return p < 0.5 ? Math.sin(p * Math.PI * 12) * 11 * Math.sin(p * Math.PI * 2) : 0;
}
/** Which way they look: -1 to the left, 1 to the right, resting at each side. */
function look(seconds: number) {
  "worklet";
  const p = (seconds % ROUNDS.look) / ROUNDS.look;
  return p < 0.88 ? eased(p, 0.38, 0.5) * 2 - 1 : 1 - eased(p, 0.88, 1) * 2;
}

const fill = { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" } as const;

/** One of the clay people. `clock` counts seconds while the scene moves; it rests at 0. */
export function StreetPerson({ who, clock, width = 128 }: { who: Person; clock: SharedValue<number>; width?: number }) {
  const breathe = useAnimatedStyle(() => ({ transform: [{ scaleY: 1.006 - Math.cos(clock.value * 1.96) * 0.006 }] }));
  const turn = useAnimatedStyle(() => {
    if (who === "keeper") return { transform: [{ translateX: 0 }, { rotate: `${Math.sin(clock.value * 1.31) * 2.5}deg` }] };
    const side = clock.value ? look(clock.value) : 0;
    return { transform: [{ translateX: side * width * 0.03 }, { rotate: `${side * 5}deg` }] };
  });
  const blink = useAnimatedStyle(() => ({ opacity: clock.value % ROUNDS.blink > ROUNDS.blink * 0.96 ? 1 : 0 }));
  const arm = useAnimatedStyle(() => ({ transform: [{ rotate: `${wave(clock.value)}deg` }] }));
  const layer = (name: Layer) => <Image source={at(personPicture(who, name))} style={fill} accessible={false} />;
  return (
    <Animated.View pointerEvents="none" style={[{ width, aspectRatio: PERSON_SHAPE, transformOrigin: JOINTS.feet }, breathe]}>
      {layer("body")}
      <Animated.View style={[fill, { transformOrigin: JOINTS.neck }, turn]}>
        {layer("head")}
        <Animated.View style={[fill, blink]}>{layer("blink")}</Animated.View>
        {/* The glass stays in front of her eye, so it turns with her head. */}
        {who === "seeker" && layer("arm")}
      </Animated.View>
      {who === "keeper" && <Animated.View style={[fill, { transformOrigin: JOINTS.shoulder }, arm]}>{layer("arm")}</Animated.View>}
    </Animated.View>
  );
}

/** Pins that come up one after another where shops will be; all of them stand there in a still picture. */
export function ShopPins({ clock, width }: { clock: SharedValue<number>; width: number }) {
  return PINS.map((pin, i) => <ShopPin key={pin.x} {...pin} left={pin.x * width} after={(i * ROUNDS.pins) / PINS.length} clock={clock} />);
}

function ShopPin({ left, up, size, after, clock }: { left: number; up: number; size: number; after: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    if (!clock.value) return { opacity: 1, transform: [{ translateY: 0 }] };
    const p = ((clock.value + ROUNDS.pins - after) % ROUNDS.pins) / ROUNDS.pins;
    const down = eased(p, 0, 0.08);
    return { opacity: p < 0.8 ? down : 1 - eased(p, 0.8, 0.88), transform: [{ translateY: (down - 1) * 12 }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left, bottom: up, width: size, height: size }, style]}>
      <View style={{ position: "absolute", left: "25%", right: "25%", bottom: -3, height: 8, borderRadius: 4, backgroundColor: "rgba(20,16,30,.28)" }} />
      <Image source={at(piecePicture("map-pin"))} style={fill} accessible={false} />
    </Animated.View>
  );
}

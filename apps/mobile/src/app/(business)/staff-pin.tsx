import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { Act, Button, Card, color, Headline, haptic, Icon, Muted, Num, Screen, ShopBoard, Slip, Text, toast, useReduceMotion } from "@/ui";
import { useAccount, useBusinessId, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { useQuietAlerts } from "@/screens/business/live-alerts";
import { setCounterPerson } from "@/screens/business/stores";

interface Person {
  name: string;
  role: string;
  pin: string | null;
}

/** The website's counter staff and their PINs (staff PIN accounts are not on the server yet). */
const STAFF: Person[] = [
  { name: "Lakshmi", role: "Cashier", pin: "2468" },
  { name: "Ravi", role: "Cashier", pin: "1357" },
];
const MAX_TRIES = 5;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

/**
 * B59 Who's at the counter? A shared counter phone: each person taps their name and their 4-digit
 * PIN, so every sale and Received tap shows who did it. As on the website, the PINs live on this
 * device for now; the owner signs in with their phone or password instead.
 */
export default function StaffPin() {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const { account } = useAccount();
  const shop = shopId ? world.shops[shopId] : undefined;
  const owner = (shop?.owner || account?.name || "Owner").split(" ")[0];
  const people: Person[] = [...STAFF, { name: owner, role: "Owner, use your phone or password", pin: null }];
  const [who, setWho] = useState(0);
  const [pin, setPin] = useState("");
  const [tries, setTries] = useState<Record<string, number>>({});
  const reduce = useReduceMotion();
  const shake = useSharedValue(0);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  useQuietAlerts();
  const person = people[who];
  const used = tries[person.name] ?? 0;
  const locked = used >= MAX_TRIES;

  const press = (key: string) => {
    if (!person.pin || locked) return;
    haptic.tap();
    if (key === "back") {
      setPin((p) => p.slice(0, -1));
      return;
    }
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length < 4) return;
    if (next === person.pin) {
      haptic.success();
      setCounterPerson(person.name);
      toast(`${person.name} is at the counter`, { tone: "ok" });
      setTimeout(() => router.replace(routes.business.counter), 250);
      return;
    }
    haptic.error();
    if (!reduce) shake.set(withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 80 }), withTiming(-4, { duration: 60 }), withTiming(0, { duration: 50 })));
    setTries((t) => ({ ...t, [person.name]: used + 1 }));
    setTimeout(() => setPin(""), 260);
  };

  const choose = (i: number) => {
    haptic.select();
    setWho(i);
    setPin("");
  };

  return (
    <Screen pad={[48, 16, 0]} back>
      {shop ? <ShopBoard shop={shop} size={17} style={{ alignSelf: "flex-start" }} /> : null}
      <Headline size={34} lh={1.05} style={{ marginTop: 20 }}>
        Who&apos;s at the counter?
      </Headline>
      <Muted size={16} style={{ marginTop: 8 }}>
        This screen is shared. Each person uses their own 4-digit PIN, so every sale and Received tap shows who did it.
      </Muted>
      <View accessibilityRole="radiogroup" accessibilityLabel="Who's at the counter" style={{ gap: 8, marginTop: 20 }}>
        {people.map((p, i) => {
          const on = i === who;
          const Box = on ? Slip : Card;
          return (
            <Box key={p.name} role="button" accessibilityLabel={`${p.name}, ${p.role}${on ? ", selected" : ""}`} onPress={() => choose(i)} style={{ padding: on ? 12 : 13, flexDirection: "row", gap: 12, alignItems: "center" }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? color.ink : color.counter, alignItems: "center", justifyContent: "center" }}>
                <Headline size={20} color={on ? color.signal : color.ink}>
                  {p.name[0]}
                </Headline>
              </View>
              <View style={{ flex: 1 }}>
                <Text weight={600}>{p.name}</Text>
                <Muted size={14}>
                  {p.role}
                  {(tries[p.name] ?? 0) >= MAX_TRIES ? ", locked" : ""}
                </Muted>
              </View>
            </Box>
          );
        })}
      </View>
      <Muted size={14} style={{ marginTop: 16 }}>
        Forgot your PIN? The owner or manager resets it from{" "}
        <Act onPress={() => router.push(routes.business.settings.staff)} color={color.ink}>
          Staff and roles
        </Act>
        .
      </Muted>
      {person.pin ? (
        <View style={{ marginTop: 24 }}>
          <Headline size={22} center>
            {locked ? `${person.name}'s PIN is locked` : `${person.name}, enter your PIN`}
          </Headline>
          <Animated.View accessible accessibilityLabel={`${pin.length} of 4 digits entered`} style={[{ flexDirection: "row", gap: 16, justifyContent: "center", marginTop: 20, marginBottom: 24 }, shaking]}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: i < pin.length ? color.ink : color.rule }} />
            ))}
          </Animated.View>
          <View accessibilityLabel="PIN pad" style={{ gap: 12 }}>
            {[0, 3, 6, 9].map((start) => (
              <View key={start} style={{ flexDirection: "row", gap: 12 }}>
                {KEYS.slice(start, start + 3).map((k) =>
                  k === "" ? (
                    <View key="blank" style={{ flex: 1, height: 64 }} />
                  ) : (
                    <Pressable
                      key={k}
                      accessibilityRole="button"
                      accessibilityLabel={k === "back" ? "Delete last digit" : k}
                      disabled={locked}
                      onPress={() => press(k)}
                      style={({ pressed }) => ({ flex: 1, height: 64, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: k === "back" ? (pressed ? color.counter : "transparent") : pressed ? color.rule : color.counter, opacity: locked ? 0.45 : 1 })}
                    >
                      {k === "back" ? <Icon name="back" size={24} /> : <Num size={30}>{k}</Num>}
                    </Pressable>
                  )
                )}
              </View>
            ))}
          </View>
          <Muted size={13} center style={{ marginTop: 16 }}>
            {used && !locked ? `Wrong PIN. ${MAX_TRIES - used} ${MAX_TRIES - used === 1 ? "try" : "tries"} left. ` : ""}
            {locked ? "Locked on this phone. The owner can reset it from Staff and roles." : "5 wrong tries lock this PIN on this phone"}
          </Muted>
          <Muted size={12} center style={{ marginTop: 8 }}>
            Staff PINs are kept on this phone for now: PIN accounts are not on the server yet. Demo PINs: Lakshmi 2468, Ravi 1357.
          </Muted>
        </View>
      ) : (
        <View style={{ marginTop: 24 }}>
          <Headline size={22} center>
            {person.name}, sign in as the owner
          </Headline>
          <Muted size={15} center style={{ marginTop: 8 }}>
            Owners don&apos;t use a PIN on a shared screen. Sign in with your phone code or password.
          </Muted>
          <Button size="lg" full style={{ marginTop: 20 }} onPress={() => router.push(routes.business.signIn)}>
            Sign in as owner
          </Button>
        </View>
      )}
    </Screen>
  );
}

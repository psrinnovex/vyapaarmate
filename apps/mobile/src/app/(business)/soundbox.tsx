import { useState } from "react";
import { Pressable, View } from "react-native";
import { inr, time } from "@shared/sync/format";
import { Button, Card, color, Headline, haptic, Icon, IconButton, LiveDot, Num, Raised, Screen, Sheet, Slip, Text, toast } from "@/ui";
import { router } from "expo-router";
import { routes } from "@/routes";
import { LANG_CODE, LANGS, receivedWords } from "@/screens/business/alerts";
import { canSpeak, chime, soundNote, speak } from "@/screens/business/sound";
import { soundboxStore, useLocal } from "@/screens/business/stores";

/**
 * BA05 Soundbox mode: reads UPI payments aloud ("₹240 received") once the shop's own Cashfree
 * account confirms them; a Received tap by staff is never read. The listening runs over every
 * screen (live-alerts.tsx); this screen turns it on or off, picks the language and tests it.
 * Phones ring a notification until the app gets a speech engine; the browser speaks.
 */
export default function Soundbox() {
  const box = useLocal(soundboxStore);
  const [picking, setPicking] = useState(false);
  const last = box.last;

  const test = () => {
    chime("paid");
    if (!speak(receivedWords(24000, box.lang), LANG_CODE[box.lang])) void soundNote("₹240 received", `Soundbox test, in ${box.lang}`);
    toast(canSpeak ? `"₹240 received", in ${box.lang}` : "This phone rings instead of speaking: the app has no speech engine yet", { tone: "info", ms: 4500 });
  };

  return (
    <Screen
      night
      pad={[48, 20, 0]}
      dock={
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button tone="out" full style={{ flex: 1 }} onPress={() => setPicking(true)} accessibilityLabel={`Language: ${box.lang}. Change it`}>
              {`Language: ${box.lang}`}
            </Button>
            <Button tone="out" full style={{ flex: 1 }} onPress={test} testID="test-sound">
              Test sound
            </Button>
          </View>
          <Text size={13} muted center>
            Needs your own Cashfree account, on any plan. Keep the phone on charge.
          </Text>
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" color={color.paper} onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.business.more))} style={{ marginLeft: -10 }} />
        <Headline size={26} color={color.paper} style={{ flex: 1 }}>
          Soundbox mode
        </Headline>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: box.on }}
          accessibilityLabel="Read payments aloud"
          hitSlop={10}
          onPress={() => {
            haptic.select();
            soundboxStore.set((s) => ({ ...s, on: !s.on }));
            toast(box.on ? "Soundbox off" : "Soundbox on: payments are read aloud", { tone: "ok" });
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <LiveDot size={10} state={box.on ? "live" : "offline"} />
          <Text size={14} weight={600} color={color.paper}>
            {box.on ? "On" : "Off"}
          </Text>
        </Pressable>
      </View>
      <View style={{ alignItems: "center", marginTop: 16 }}>
        <Speaker on={box.on} />
        <Num size={64} lh={1} color={color.signal} style={{ marginTop: 16 }}>
          {inr(last?.amount ?? 24000)}
        </Num>
        <Headline size={24} color={color.paper} style={{ marginTop: 8 }} center>
          {last ? `received from ${last.payer}` : "received"}
        </Headline>
        <Text size={15} muted style={{ marginTop: 8 }} center>
          {last ? `Read aloud in ${box.lang}, ${time(last.at)}` : `How a payment sounds, in ${box.lang}`}
        </Text>
      </View>
      <Raised style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 24 }}>
        <Text size={15} lh={1.45} color={color.paper}>
          Reads a payment only after your own Cashfree account confirms it. A Received tap by staff is never read aloud, so nobody can fake one.
        </Text>
      </Raised>
      <Sheet open={picking} onClose={() => setPicking(false)} label="Language" title="Read payments in">
        <View style={{ gap: 8, marginTop: 8 }}>
          {LANGS.map((lang) => {
            const on = lang === box.lang;
            const Box = on ? Slip : Card;
            return (
              <Box
                key={lang}
                role="button"
                accessibilityLabel={lang}
                onPress={() => {
                  haptic.select();
                  soundboxStore.set((s) => ({ ...s, lang }));
                  setPicking(false);
                }}
                style={{ paddingVertical: on ? 12 : 13, paddingHorizontal: on ? 14 : 15, flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <Text weight={on ? 600 : 400} style={{ flex: 1 }}>
                  {lang}
                </Text>
                {on && <Icon name="check" size={20} />}
              </Box>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}

/** The speaker in a quiet ring: green while the soundbox listens, grey when it's off. */
function Speaker({ on }: { on: boolean }) {
  return (
    <View style={{ width: 160, height: 160, borderRadius: 80, backgroundColor: color.nightRaised, borderWidth: 1, borderColor: color.nightRule, alignItems: "center", justifyContent: "center" }}>
      <Icon name="speaker" size={44} color={on ? color.signal : color.nightMuted} />
    </View>
  );
}

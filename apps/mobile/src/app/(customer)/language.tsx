import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Chip, Clay, color, font, haptic, Headline, Panel, Screen, Text, toast } from "@/ui";
import { prefs } from "@/sync";
import { routes } from "@/routes";
import { goBack } from "@/screens/customer/kit";
import { LANGUAGE_CHOICES } from "@/screens/customer/onboarding";

const SCRIPT = { te: font.te, kn: font.kn, hi: font.hi } as const;

/** CA03 Choose your language: saved on the phone (prefs "language"); first run goes on to CA04. */
export default function Language() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [code, setCode] = useState("en");
  useEffect(() => {
    void prefs.get("language").then((saved) => {
      if (saved) setCode(saved);
    });
  }, []);

  const done = () => {
    void prefs.set("language", code);
    if (first) router.replace(routes.customer.locationFirst);
    else {
      toast(`Language: ${LANGUAGE_CHOICES.find((l) => l.code === code)?.name ?? "English"}`, { tone: "ok" });
      goBack(routes.customer.settings);
    }
  };

  return (
    <Screen
      back={!first}
      dock={
        <>
          <Button size="lg" full onPress={done}>
            Continue
          </Button>
          <Text size={13} muted center>
            You can change this any time in Settings
          </Text>
        </>
      }
    >
      <Clay name="globe_with_meridians" size={84} style={{ marginTop: 8 }} />
      <Headline size={34} style={{ marginTop: 16 }}>
        Choose your language
      </Headline>
      <Text size={15} muted style={{ marginTop: 8 }}>
        <Text size={15} muted style={{ fontFamily: font.te }}>
          భాష ఎంచుకోండి
        </Text>
        ,{" "}
        <Text size={15} muted style={{ fontFamily: font.kn }}>
          ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ
        </Text>
        ,{" "}
        <Text size={15} muted style={{ fontFamily: font.hi }}>
          भाषा चुनें
        </Text>
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Language" style={{ gap: 12, marginTop: 12 }}>
        {LANGUAGE_CHOICES.map((l) => {
          const on = l.code === code;
          return (
            <Pressable
              key={l.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={l.english}
              onPress={() => {
                haptic.select();
                setCode(l.code);
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 16,
                borderRadius: 14,
                borderWidth: on ? 2 : 1,
                margin: on ? 0 : 1,
                borderColor: on || pressed ? color.ink : color.rule,
              })}
            >
              <View style={{ flex: 1 }}>
                {l.script ? (
                  <Text size={26} lh={1.3} style={{ fontFamily: SCRIPT[l.script] }}>
                    {l.name}
                  </Text>
                ) : (
                  <Headline size={26} lh={1.3}>
                    {l.name}
                  </Headline>
                )}
              </View>
              <Text size={14} muted>
                {l.english}
              </Text>
              {on && (
                <Chip tone="ok" icon="check">
                  Chosen
                </Chip>
              )}
            </Pressable>
          );
        })}
      </View>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Menus stay in the language each shop writes them in. The app is in English for now; your choice is kept for when your language arrives.
        </Text>
      </Panel>
    </Screen>
  );
}

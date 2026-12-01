import { View } from "react-native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip, color, Headline, LiveDot, night, Text, ThemeContext } from "@/ui";
import { VARIANT } from "@/sync/config";

const MARK = require("../../assets/brand/mark-on-dark.png");

/**
 * CA01 / BA01 splash: the night stage with the mark, the name and a live line while the app checks
 * the session. Shown from the moment fonts load until the first screen is ready.
 */
export function Splash({ status }: { status?: string }) {
  const insets = useSafeAreaInsets();
  const business = VARIANT === "business";
  return (
    <ThemeContext.Provider value={night}>
      <View style={{ flex: 1, backgroundColor: color.ink }} accessibilityLabel={business ? "VyapaarMate Business" : "VyapaarMate"}>
        <StatusBar style="light" />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: business ? 14 : 16, paddingBottom: 144 }}>
          <Image source={MARK} style={{ width: 96, height: 96 }} contentFit="contain" accessible={false} />
          <Headline size={business ? 38 : 40} color={color.paper}>
            VyapaarMate
          </Headline>
          {business ? (
            <Chip style={{ backgroundColor: color.signal, alignSelf: "center" }}>Business</Chip>
          ) : (
            <Text size={16} muted>
              Order ahead from shops near you
            </Text>
          )}
        </View>
        <View style={{ position: "absolute", left: 16, right: 16, bottom: 24 + insets.bottom, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center" }}>
          <LiveDot />
          <Text size={14} muted accessibilityLiveRegion="polite">
            {status ?? (business ? "Opening your counter" : "Checking your session")}
          </Text>
        </View>
      </View>
    </ThemeContext.Provider>
  );
}

import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { color, haptic, Text } from "@/ui";
import { hideNotice, useBars } from "@/sync";

/** The team's lines (ordering paused, a notice) above every screen of the app; the screens start under them. */
export function UnderNotices({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const bars = useBars();
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      {bars.length > 0 && (
        <View style={{ paddingTop: insets.top, backgroundColor: color.pendingBg }}>
          {bars.map((bar, i) => (
            <View key={bar.id} accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingVertical: 8, paddingLeft: 20, paddingRight: bar.canHide ? 8 : 20, borderTopWidth: i ? 1 : 0, borderTopColor: "rgba(0,0,0,0.08)" }}>
              <Text size={14} lh={1.4} color={color.pending} style={{ flex: 1 }}>
                {bar.text}
              </Text>
              {bar.canHide ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hide this notice"
                  hitSlop={8}
                  onPress={() => {
                    haptic.select();
                    hideNotice(bar.id);
                  }}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}
                >
                  <Text size={14} weight={600} color={color.pending}>
                    Hide
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      )}
      <SafeAreaInsetsContext.Provider value={bars.length ? { ...insets, top: 0 } : insets}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}

import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import type { PhotoUploadState } from "@/sync/upload";
import { Text } from "./text";
import { color } from "./theme";

/** Sits over a photo tile while it uploads: progress, or what went wrong with "Try again". */
export function UploadVeil({ state, onRetry }: { state: PhotoUploadState; onRetry: () => void }) {
  const bar = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(state.progress * 100)}%`, { duration: 160 }) }), [state.progress]);
  if (state.status !== "uploading" && state.status !== "failed") return null;
  const failed = state.status === "failed";
  return (
    <View
      accessibilityRole={failed ? "alert" : "progressbar"}
      accessibilityLiveRegion="polite"
      accessibilityValue={failed ? undefined : { min: 0, max: 100, now: Math.round(state.progress * 100) }}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: 8,
        backgroundColor: failed ? "rgba(140,20,20,0.78)" : "rgba(0,0,0,0.45)",
      }}
    >
      {failed ? (
        <>
          <Text size={12} weight={700} color={color.paper} center>
            {state.error}
          </Text>
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
            <Text size={12} weight={700} color={color.paper} style={{ textDecorationLine: "underline" }}>
              Try again
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={{ width: "70%", maxWidth: 120, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.35)", overflow: "hidden" }}>
            <Animated.View style={[{ height: "100%", backgroundColor: color.signal }, bar]} />
          </View>
          <Text size={12} weight={700} color={color.paper}>
            {state.stage === "processing" ? "Finishing…" : `${Math.round(state.progress * 100)}%`}
          </Text>
        </>
      )}
    </View>
  );
}

import { useState } from "react";
import { Image } from "expo-image";
import { iconFor, iconPath } from "@shared/festivals";
import { API_URL, useClock, usePlatform, VARIANT } from "@/sync";

const OWN = { light: require("../../assets/brand/mark-on-light.png"), dark: require("../../assets/brand/mark-on-dark.png") };

/** The VyapaarMate mark, or the icon the team chose for this app or the festival, live (features/festivals.ts). */
export function BrandMark({ size = 32, on = "light" }: { size?: number; on?: "light" | "dark" }) {
  const icon = iconFor(VARIANT, useClock(60_000), usePlatform());
  // Without a connection our own mark shows, never an empty space.
  const [broken, setBroken] = useState("");
  const live = icon && icon !== broken ? icon : null;
  return <Image source={live ? { uri: `${API_URL}${iconPath(VARIANT, live)}` } : OWN[on]} onError={() => live && setBroken(live)} style={{ width: size, height: size, borderRadius: live ? Math.round(size * 0.22) : 0 }} contentFit="contain" accessible={false} />;
}

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { iconFestival, type Festival } from "@shared/festivals";
import type { PlatformFacts } from "@shared/platform";
import AppIcon from "../../modules/app-icon";
import { VARIANT } from "./config";
import { usePlatform } from "./platform";
import { prefs } from "./storage";

/**
 * The festival icon on the home screen. The app offers it and the person decides, and it goes back to
 * the everyday icon after the festival: by itself on Android the next time they use the app, with
 * their tap on an iPhone, where Apple asks for one.
 */

/** What this phone has: the icons in this build, the one on the home screen, and what the person said. */
export interface HomeIcon {
  icons: string[];
  /** "" is the everyday icon. */
  current: string;
  /** The festival whose icon they took. */
  taken: string;
  /** The festival whose icon they didn't want. */
  refused: string;
}

export type HomeIconStep = { offer: Festival | null; goBack: boolean; want: string };

/** What to ask, and the icon that should be there: the festival's while they took it and it is on, else the everyday one. */
export function homeIconStep(phone: HomeIcon, facts: PlatformFacts, now: number): HomeIconStep {
  const on = iconFestival(VARIANT, now, facts);
  // A picture the team uploaded, or a theme newer than this app, isn't on the phone.
  const festival = on && phone.icons.includes(on.icons[VARIANT]!) ? on : null;
  const taken = festival !== null && phone.taken === festival.id;
  const want = taken ? festival.icons[VARIANT]! : "";
  return { want, offer: festival && !taken && phone.refused !== festival.id ? festival : null, goBack: phone.current !== "" && want === "" };
}

const NONE: HomeIcon = { icons: [], current: "", taken: "", refused: "" };
let phone = NONE;
const listeners = new Set<() => void>();
const set = (next: Partial<HomeIcon>) => {
  phone = { ...phone, ...next };
  for (const tell of listeners) tell();
};
const onPhone = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

async function read() {
  if (!AppIcon) return;
  const [state, taken, refused] = await Promise.all([AppIcon.state().catch(() => null), prefs.get("icon.taken"), prefs.get("icon.refused")]);
  if (state) set({ ...state, taken: taken ?? "", refused: refused ?? "" });
}

/** iPhone: changes it now. Android changes when the person leaves the app (useHomeIconChange). */
async function change(icon: string) {
  if (!AppIcon?.change) return;
  await AppIcon.change(icon).catch(() => undefined);
  await read();
}

export function useHomeIcon(now: number) {
  const facts = usePlatform();
  const here = useSyncExternalStore(onPhone, () => phone, () => phone);
  // Again when the app comes back: Android changes the icon while it is away.
  useEffect(() => {
    void read();
    const front = AppState.addEventListener("change", (state) => state === "active" && void read());
    return () => front.remove();
  }, []);
  const step = homeIconStep(here, facts, now);
  return {
    ...step,
    current: here.current,
    take(festival: Festival) {
      set({ taken: festival.id });
      void prefs.set("icon.taken", festival.id);
      void change(festival.icons[VARIANT]!);
    },
    refuse(festival: Festival) {
      set({ refused: festival.id });
      void prefs.set("icon.refused", festival.id);
    },
    /** The everyday icon again, and no second offer for this festival. */
    everyday() {
      const refused = here.taken || here.refused;
      set({ taken: "", refused });
      void prefs.set("icon.taken", "");
      void prefs.set("icon.refused", refused);
      void change("");
    },
  };
}

/** Android, on the first tab and in settings only: a change there never closes a page someone is in the middle of. */
export function useHomeIconChange(want: string, current: string) {
  useFocusEffect(
    useCallback(() => {
      if (!AppIcon?.changeOnLeaving) return;
      AppIcon.changeOnLeaving(want === current ? null : want);
      return () => AppIcon?.changeOnLeaving?.(null);
    }, [want, current]),
  );
}

/** Android waits for the person to leave the app. */
export const CHANGES_ON_LEAVING = Boolean(AppIcon?.changeOnLeaving);

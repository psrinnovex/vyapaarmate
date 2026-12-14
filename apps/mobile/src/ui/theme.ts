import { createContext, useContext } from "react";
import { Easing } from "react-native-reanimated";

/** Design system v2 ("Live Counter") tokens: docs/design-system-v2.md and app/vm.css. */
export const color = {
  ink: "#000000",
  paper: "#FFFFFF",
  signal: "#1EC926",
  signalPressed: "#18B820",
  leaf: "#06702A",
  counter: "#F2F4F0",
  rule: "#DFE3DC",
  smoke: "#5B6259",
  /** Switch border when off. */
  stone: "#7C847A",
  veg: "#0F8A2C",
  nonVeg: "#C62828",
  /** Egg: the non-veg triangle (egg counts as non-veg under FSSAI); its label says egg. */
  egg: "#C62828",
  pending: "#8A5A00",
  pendingBg: "#FFF1D6",
  alert: "#C21F1F",
  alertPressed: "#A91A1A",
  alertBg: "#FDE7E7",
  info: "#0B5CAD",
  infoBg: "#E5F0FB",
  done: "#06702A",
  doneBg: "#E7F8E5",
  // The night stage (one per page, and the app's dark mode).
  nightRaised: "#111611",
  nightRule: "#262D25",
  nightMuted: "#A6ADA3",
} as const;

/** Radius by role: 6 controls and rows, 14 cards and sheets, 28 stages; round for chips and dots. */
export const radius = { control: 6, button: 8, buttonLg: 10, card: 14, sheet: 22, stage: 28, round: 999 } as const;

/** The one crisp shadow for floating things (sheets, toasts, devices). */
export const shadow = {
  shadowColor: "#000",
  shadowOpacity: 0.35,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 18 },
  elevation: 12,
} as const;

/** Type scale (1.25). Headlines, counter numbers and labels use Anek; body uses Instrument Sans. */
export const size = { xs: 13, sm: 16, md: 20, lg: 25, xl: 31, x2: 39, x3: 49, x4: 61 } as const;

/** Font family names, as loaded in src/ui/fonts.ts (static instances of the variable fonts). */
export const font = {
  headline: "AnekHeadline", // Anek width 108, weight 760 (.d)
  sign: "AnekSign", // Anek width 114, weight 700 (signboard names)
  counter: "AnekCounter", // Anek width 82, weight 650, tabular figures (.num)
  label: "AnekLabel", // Anek width 100, weight 600 (buttons, labels)
  anek: "AnekBody", // Anek width 100, weight 500
  body: "Instrument400",
  body500: "Instrument500",
  body600: "Instrument600",
  body700: "Instrument700",
  te: "AnekTelugu",
  kn: "AnekKannada",
  hi: "AnekDevanagari",
} as const;

export type Weight = 400 | 500 | 600 | 700;
/** Interface text tops out at 600 (unslop: hierarchy from size and colour, not weight); 700 asks for 600. */
export const bodyFont = (weight: Weight = 400) =>
  weight >= 600 ? font.body600 : weight >= 500 ? font.body500 : font.body;

/** Motion: 120 / 200 / 320 / 600 ms, one ease-out curve. Springs are critically damped: they settle, never bounce. */
export const motion = {
  t1: 120,
  t2: 200,
  t3: 320,
  t4: 600,
  ease: Easing.bezier(0.2, 0.8, 0.2, 1),
  spring: { stiffness: 380, damping: 40, mass: 1 },
} as const;

export interface Theme {
  night: boolean;
  bg: string;
  raised: string;
  text: string;
  muted: string;
  rule: string;
  /** Green for text and icons: leaf on paper, signal on the night stage. */
  green: string;
  field: string;
}

export const light: Theme = {
  night: false,
  bg: color.paper,
  raised: color.counter,
  text: color.ink,
  muted: color.smoke,
  rule: color.rule,
  green: color.leaf,
  field: color.paper,
};

export const night: Theme = {
  night: true,
  bg: color.ink,
  raised: color.nightRaised,
  text: color.paper,
  muted: color.nightMuted,
  rule: color.nightRule,
  green: color.signal,
  field: color.nightRaised,
};

export const ThemeContext = createContext<Theme>(light);

/** The palette for where a component sits: paper, or inside a night stage (`<Night>`, `<Screen night>`). */
export function useTheme() {
  return useContext(ThemeContext);
}

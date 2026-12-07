import { createContext, useContext } from "react";
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from "react-native";
import { bodyFont, color as palette, font, useTheme, type Weight } from "./theme";

export type TextVariant = "body" | "headline" | "num" | "label" | "anek";

export interface TextProps extends RNTextProps {
  /** body: Instrument Sans; headline: Anek wide (.d); num: Anek condensed counter numbers (.num); label: Anek 600 (buttons); anek: Anek 500. */
  variant?: TextVariant;
  /** Font size in px. Defaults: body 16, headline 28, num 16, label 16. Nested text inherits. */
  size?: number;
  /** Body weight (Instrument Sans 400/500/600; 700 renders as 600). Never use fontWeight: each weight is its own font. */
  weight?: Weight;
  /** Secondary text colour (smoke, or #A6ADA3 on the night stage). */
  muted?: boolean;
  /** Green text: leaf on paper, signal on night. */
  green?: boolean;
  color?: string;
  /** Line height as a multiple of the size (body 1.5, headline 1, num 1.15, label 1.2). */
  lh?: number;
  center?: boolean;
}

const InText = createContext(false);

const DEFAULTS: Record<TextVariant, { size: number; lh: number }> = {
  body: { size: 16, lh: 1.5 },
  headline: { size: 28, lh: 1 },
  num: { size: 16, lh: 1.15 },
  label: { size: 16, lh: 1.2 },
  anek: { size: 16, lh: 1.3 },
};

function familyOf(variant: TextVariant, weight: Weight | undefined) {
  switch (variant) {
    case "headline":
      return font.headline;
    case "num":
      return font.counter;
    case "label":
      return font.label;
    case "anek":
      return font.anek;
    default:
      return bodyFont(weight);
  }
}

/**
 * Text in the design's type styles. A Text inside another keeps the outer size and colour unless
 * given its own, so `<Text>Sent to <Text weight={700}>+91 98490 12345</Text>.</Text>` works.
 */
export function Text({ variant = "body", size, weight, muted, green, color, lh, center, style, ...rest }: TextProps) {
  const theme = useTheme();
  const nested = useContext(InText);
  const base = DEFAULTS[variant];
  const s: TextStyle = { fontFamily: familyOf(variant, weight) };
  const fontSize = size ?? (nested ? undefined : base.size);
  if (fontSize !== undefined) s.fontSize = fontSize;
  if (fontSize !== undefined && (!nested || lh !== undefined)) s.lineHeight = Math.round(fontSize * (lh ?? base.lh));
  const tint = color ?? (muted ? theme.muted : green ? theme.green : nested ? undefined : theme.text);
  if (tint) s.color = tint;
  if (variant === "headline") s.letterSpacing = -0.01 * (fontSize ?? base.size);
  if (variant === "num") s.fontVariant = ["tabular-nums", "lining-nums"];
  if (center) s.textAlign = "center";
  const text = <RNText {...rest} style={[s, style]} />;
  return nested ? text : <InText.Provider value>{text}</InText.Provider>;
}

/** Headline (.d): Anek wide and heavy. */
export const Headline = (props: Omit<TextProps, "variant">) => <Text accessibilityRole="header" {...props} variant="headline" />;
/** Counter number (.num): money, counts, tokens, times. */
export const Num = (props: Omit<TextProps, "variant">) => <Text {...props} variant="num" />;
/** Button and label text: Anek 600. */
export const Label = (props: Omit<TextProps, "variant">) => <Text {...props} variant="label" />;
/** Secondary text. */
export const Muted = (props: Omit<TextProps, "muted">) => <Text {...props} muted />;
/** A field's error line: alert red, 14px, weight 500. */
export const ErrorText = (props: TextProps) => <Text accessibilityRole="alert" size={14} weight={500} color={palette.alert} {...props} />;

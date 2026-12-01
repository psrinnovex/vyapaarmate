import { memo, useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import QRCode from "qrcode";
import { ICONS, type IconName } from "./icons";
import { useTheme } from "./theme";

export type { IconName };

/** A line icon from the design kit (same names as ui/vm/icons.ts). Decorative unless given a title. */
export const Icon = memo(function Icon({
  name,
  size = 22,
  color,
  strokeWidth = 2,
  title,
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  title?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const stroke = color ?? theme.text;
  return (
    <View
      style={[{ width: size, height: size, flexShrink: 0 }, style]}
      accessible={Boolean(title)}
      accessibilityLabel={title}
      accessibilityRole={title ? "image" : undefined}
      importantForAccessibility={title ? "yes" : "no-hide-descendants"}
      pointerEvents="none"
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {ICONS[name].map(([tag, props], i) =>
          tag === "path" ? <Path key={i} {...props} /> : tag === "circle" ? <Circle key={i} {...props} /> : <Rect key={i} {...props} />
        )}
      </Svg>
    </View>
  );
});

/** The modules of a QR code as one path (runs of dark modules merged), with a 2-module quiet zone. */
export function qrPath(value: string) {
  const code = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = code.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!code.modules.data[y * n + x]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < n && code.modules.data[y * n + x + run]) run++;
      d += `M${x + 2} ${y + 2}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return { d, box: n + 4 };
}

/** A QR code for a shop link or a UPI payment link, drawn crisp at any size on a white square. */
export function Qr({ value, size = 220, label = "QR code" }: { value: string; size?: number; label?: string }) {
  const { d, box } = useMemo(() => qrPath(value), [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size, backgroundColor: "#fff" }}>
      <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`}>
        <Path d={d} fill="#000" />
      </Svg>
    </View>
  );
}

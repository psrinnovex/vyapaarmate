import { useMemo, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageSource } from "expo-image";
import { BLUR, oldWidthsFor, parseRef, photoUrl, widthsFor } from "@shared/media/ref";
import { MEDIA_BASE } from "@/sync/config";
import { color } from "./theme";

/**
 * A stored photo ("m_<id>.<w>x<h>.<colour>", features/media/ref.ts): laid out at its own shape (or
 * `ratio`), painted in its average colour with the 16 px blurred copy at once, then the right size
 * fades in. expo-image picks among the WebP sizes for the view's width and the screen's density.
 * Plain URLs (an on-device preview while uploading) show as they are.
 */
export function Photo({
  value,
  alt,
  ratio,
  fit = "cover",
  priority = false,
  radius = 0,
  style,
  fallback = null,
}: {
  value: string | null | undefined;
  alt: string;
  /** Width / height, e.g. 1 for square, 16 / 9. Defaults to the photo's own shape. */
  ratio?: number;
  fit?: "cover" | "contain";
  priority?: boolean;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  fallback?: ReactNode;
}) {
  const ref = parseRef(value);
  // A photo that can't load (offline, removed) keeps its colour block instead of a broken image.
  const [failed, setFailed] = useState<string | null>(null);
  // A photo stored before the 960 px and own-width sizes: try its older WebP sizes first.
  const [old, setOld] = useState<string | null>(null);
  const plain = !ref && value && /^(data:image\/|blob:|file:|content:|ph:|https?:\/\/)/.test(value) ? value : null;
  const sources = useMemo<ImageSource[] | null>(() => {
    const r = parseRef(value);
    if (!r) return null;
    return (old === value ? oldWidthsFor(r.width) : widthsFor(r.width)).map((w) => ({ uri: photoUrl(r, w, MEDIA_BASE), width: w, height: Math.round((w * r.height) / r.width) }));
  }, [value, old]);
  if (!ref && !plain) return <>{fallback}</>;
  const frame: ViewStyle = {
    overflow: "hidden",
    borderRadius: radius,
    aspectRatio: ratio ?? (ref ? ref.width / ref.height : undefined),
    backgroundColor: ref?.color ?? "#EEF0EC",
  };
  return (
    <View style={[frame, style]} accessible accessibilityRole="image" accessibilityLabel={alt}>
      {failed === value ? null : (
      <Image
        source={plain ? { uri: plain } : sources}
        placeholder={ref ? { uri: photoUrl(ref, BLUR, MEDIA_BASE) } : undefined}
        placeholderContentFit="cover"
        contentFit={fit}
        transition={plain ? 0 : 220}
        priority={priority ? "high" : "normal"}
        cachePolicy="memory-disk"
        recyclingKey={value ?? undefined}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: ref?.color ?? color.counter }}
        accessible={false}
        onError={() => (ref && old !== value ? setOld(value ?? null) : setFailed(value ?? null))}
      />
      )}
    </View>
  );
}

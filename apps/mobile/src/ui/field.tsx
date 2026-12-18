import { forwardRef, useState, type ReactNode, type RefObject } from "react";
import { Platform, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { ErrorText, Muted, Text } from "./text";
import { color, font, radius, useTheme } from "./theme";

export interface FieldProps extends Omit<TextInputProps, "style"> {
  /** The words above the box (.lbl). */
  label?: string;
  /** Grey help under the box. */
  hint?: string;
  /** Error under the box; also marks the box invalid. */
  error?: string | null;
  invalid?: boolean;
  /** Before and after the text: an icon, "+91" (use <FieldPrefix>), a show-password button. */
  pre?: ReactNode;
  post?: ReactNode;
  multiline?: boolean;
  /** Lines for a multiline box (default 3). */
  rows?: number;
  /** Box height (default 48). */
  height?: number;
  /** The text's font: a signboard font for a name in Telugu, Kannada or Hindi. */
  fontFamily?: string;
  /** The field to focus when the keyboard's Next is pressed. The last field submits instead. */
  next?: RefObject<TextInput | null>;
  /** Around the whole field (label, box, messages). */
  style?: StyleProp<ViewStyle>;
  /** The box itself. */
  boxStyle?: StyleProp<ViewStyle>;
}

/**
 * A text field in the designed box (.inp): 48 px, hairline border, 6 px corners; focus shows a
 * 2 px leaf border with a soft ring, an error a red one. Keyboard: `next` moves on, the last
 * field's `onSubmitEditing` submits.
 */
export const Field = forwardRef<TextInput, FieldProps>(function Field(
  { label, hint, error, invalid, pre, post, multiline, rows = 3, height = 48, next, style, boxStyle, onFocus, onBlur, onSubmitEditing, returnKeyType, editable = true, fontFamily, ...input },
  ref
) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const bad = Boolean(invalid || error);
  // A locked field never looks like it is being typed in, even when tapped.
  const lit = focused && editable;
  const edge = bad ? color.alert : lit ? color.leaf : theme.night ? theme.rule : color.rule;
  const ring = bad ? "rgba(194,31,31,0.14)" : "rgba(6,112,42,0.18)";
  const thick = lit || bad ? 2 : 1;
  const box = (
    <View style={{ position: "relative" }}>
      {(lit || bad) && (
        <View pointerEvents="none" style={{ position: "absolute", top: -3, left: -3, right: -3, bottom: -3, borderRadius: radius.control + 3, borderWidth: 3, borderColor: ring }} />
      )}
      <View
        style={[
          {
            flexDirection: "row",
            alignItems: multiline ? "stretch" : "center",
            gap: 8,
            minHeight: multiline ? Math.max(96, rows * 24 + 24) : height,
            height: multiline ? undefined : height,
            paddingHorizontal: 14 - (thick - 1),
            borderWidth: thick,
            borderColor: edge,
            borderRadius: radius.control,
            backgroundColor: editable ? theme.field : theme.raised,
          },
          boxStyle,
        ]}
      >
        {typeof pre === "string" ? <Muted>{pre}</Muted> : pre}
        <TextInput
          ref={ref}
          {...input}
          editable={editable}
          multiline={multiline}
          numberOfLines={multiline ? rows : undefined}
          textAlignVertical={multiline ? "top" : "center"}
          placeholderTextColor={theme.muted}
          selectionColor={color.leaf}
          cursorColor={color.leaf}
          accessibilityLabel={input.accessibilityLabel ?? label}
          accessibilityState={{ disabled: !editable }}
          aria-invalid={bad || undefined}
          returnKeyType={returnKeyType ?? (next ? "next" : multiline ? "default" : "done")}
          submitBehavior={next ? "submit" : multiline ? "newline" : "blurAndSubmit"}
          onSubmitEditing={(event) => {
            if (next?.current) next.current.focus();
            onSubmitEditing?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            {
              flex: 1,
              minWidth: 0,
              alignSelf: "stretch",
              paddingVertical: multiline ? 12 : 0,
              fontFamily: fontFamily ?? font.body,
              fontSize: 16,
              lineHeight: multiline ? 24 : undefined,
              color: theme.text,
            },
            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
          ]}
        />
        {typeof post === "string" ? <Muted>{post}</Muted> : post}
      </View>
    </View>
  );
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text size={15} weight={600} lh={1.4}>
          {label}
        </Text>
      ) : null}
      {box}
      {error ? <ErrorText>{error}</ErrorText> : hint ? <Muted size={14}>{hint}</Muted> : null}
    </View>
  );
});

/** "+91" before a phone number: bold, with a hairline after it (as on the sign-in boards). */
export function FieldPrefix({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ paddingRight: 10, borderRightWidth: 1, borderRightColor: theme.night ? theme.rule : color.rule, alignSelf: "center" }}>
      <Text weight={600} lh={1.2}>
        {children}
      </Text>
    </View>
  );
}

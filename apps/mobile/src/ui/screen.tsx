import { useCallback, useContext, useId, useState, type ReactNode } from "react";
import { RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router, useFocusEffect } from "expo-router";
import { BottomTabBarHeightContext } from "expo-router/tabs";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { IconButton } from "./button";
import { setToastInset } from "./toast";
import { splitPinned } from "./pinned";
import { color, light, night as nightTheme, ThemeContext } from "./theme";

/** Board padding was drawn under a 44 px status bar: taller notches get the difference on top. */
const BOARD_STATUS_BAR = 44;

export interface ScreenProps {
  children: ReactNode;
  /** Show the back button (top left, 44 px, as on the boards). Android's back button works anyway. */
  back?: boolean;
  /** Where Back goes when there is no screen to return to (default: the app's start). */
  backTo?: string;
  onBack?: () => void;
  /** The night stage (black, white text): splash, live screens. */
  night?: boolean;
  bg?: string;
  /** Board padding [top, sides, bottom] (default 48, 20, 0). */
  pad?: [number, number, number?];
  /** Scrolls (default). Pass false for screens that fit by design (splash). */
  scroll?: boolean;
  /** Actions pinned to the bottom (a Pay button): they ride above the keyboard and settle back. */
  dock?: ReactNode;
  /** Pull to refresh; the spinner shows until the promise settles. */
  onRefresh?: () => Promise<unknown> | void;
  /** Style for the content column. */
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Every screen sits in one of these: safe areas, the board's padding, the status bar colour, a
 * keyboard-aware scroll (the focused field stays in view), pull to refresh, and the bottom dock.
 * Inside the tab bar it keeps clear of the tabs.
 */
export function Screen({ children, back, backTo = "/", onBack, night = false, bg, pad = [48, 20, 0], scroll = true, dock, onRefresh, contentStyle, testID }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const tabBar = useContext(BottomTabBarHeightContext) ?? 0;
  const [refreshing, setRefreshing] = useState(false);
  const [dockHeight, setDockHeight] = useState(0);
  const theme = night ? nightTheme : light;
  const background = bg ?? theme.bg;
  const [padTop, padSide, padBottom = 0] = pad;
  const top = padTop + Math.max(0, insets.top - BOARD_STATUS_BAR);
  // A scrolling page starts under the status bar, so nothing scrolls behind the clock; its first
  // child stays pinned at the top when it asked to (TitleBar does), with a hairline once the page moves.
  const scrollTop = Math.max(0, top - insets.top);
  const { head: pin, rest } = scroll ? splitPinned(children) : { head: null, rest: children };
  const [lifted, setLifted] = useState(false);
  // Outside the tab bar the dock keeps clear of the home indicator; in tabs the tab bar does.
  const dockBottom = tabBar ? 12 : Math.max(24, insets.bottom + 8);
  const bottomSpace = (dock ? dockHeight : 0) + padBottom + (tabBar ? 16 : Math.max(24, insets.bottom));

  // Toasts float above this screen's tab bar and dock while it is the one showing.
  const owner = useId();
  const toastInset = tabBar + (dock ? dockHeight : 0);
  useFocusEffect(
    useCallback(() => {
      setToastInset(owner, toastInset);
      return () => setToastInset(owner, null);
    }, [owner, toastInset])
  );

  const refresh = useCallback(() => {
    if (!onRefresh) return;
    setRefreshing(true);
    void Promise.resolve(onRefresh())
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, [onRefresh]);

  const goBack = useCallback(() => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace(backTo as never);
  }, [onBack, backTo]);

  const column: ViewStyle = { width: "100%", maxWidth: 560, alignSelf: "center", paddingHorizontal: padSide };
  const head = back ? <IconButton name="back" label="Back" onPress={goBack} style={{ marginLeft: -10 }} /> : null;

  const content = scroll ? (
    <KeyboardAwareScrollView
      bottomOffset={(dock ? dockHeight : 0) + 16}
      keyboardShouldPersistTaps="handled"
      style={{ marginTop: insets.top }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: scrollTop, paddingBottom: bottomSpace }}
      stickyHeaderIndices={pin ? [0] : undefined}
      onScroll={pin ? (e) => setLifted(e.nativeEvent.contentOffset.y > scrollTop) : undefined}
      scrollEventThrottle={pin ? 32 : undefined}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.green} colors={[color.leaf]} progressViewOffset={scrollTop} /> : undefined}
      showsVerticalScrollIndicator={false}
    >
      {pin ? (
        <View style={{ backgroundColor: background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: lifted ? theme.rule : "transparent" }}>
          <View style={column}>{pin}</View>
        </View>
      ) : null}
      <View style={[column, { flexGrow: 1 }, contentStyle]}>
        {head}
        {rest}
      </View>
    </KeyboardAwareScrollView>
  ) : (
    <View style={[column, { flex: 1, paddingTop: top, paddingBottom: bottomSpace }, contentStyle]}>
      {head}
      {children}
    </View>
  );

  return (
    <ThemeContext.Provider value={theme}>
      <View style={{ flex: 1, backgroundColor: background }} testID={testID}>
        <StatusBar style={night ? "light" : "dark"} />
        {content}
        {dock ? (
          <KeyboardStickyView offset={{ closed: 0, opened: tabBar + dockBottom - 12 }} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
            <View onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)} pointerEvents="box-none">
              <Fade color={background} />
              <View style={{ backgroundColor: background, paddingHorizontal: 16, paddingTop: 0, paddingBottom: dockBottom }}>
                <View style={{ width: "100%", maxWidth: 560, alignSelf: "center", gap: 8 }}>{dock}</View>
              </View>
            </View>
          </KeyboardStickyView>
        ) : null}
      </View>
    </ThemeContext.Provider>
  );
}

/** The dock's soft top edge: the page fades out over 18 px instead of being cut. */
function Fade({ color: tint }: { color: string }) {
  return (
    <Svg height={18} width="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id="dockfade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tint} stopOpacity={0} />
          <Stop offset="1" stopColor={tint} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="18" fill="url(#dockfade)" />
    </Svg>
  );
}

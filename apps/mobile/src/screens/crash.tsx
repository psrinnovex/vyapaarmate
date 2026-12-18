import { Component, useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { router, type ErrorBoundaryProps } from "expo-router";
import { Button, color, Headline, Muted } from "@/ui";
import { reportError } from "@/sync/report";
import { routes } from "@/routes";

/**
 * Shown in place of a screen that failed while drawing, so the app stays open (without it React
 * Native closes the app). The error goes to the team's System health. Used as the ErrorBoundary of
 * the root layout and of each app's layout; it needs no provider, as the one around it may be what
 * failed.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, "screen");
  }, [error]);
  const start = () => {
    try {
      router.replace(routes.start);
    } catch {
      // The navigator itself may be what failed: trying again redraws it.
    }
    void retry();
  };
  return (
    <View style={{ flex: 1, backgroundColor: color.paper, paddingHorizontal: 24, paddingTop: 96, paddingBottom: 48, gap: 12 }} accessibilityRole="alert">
      <Headline size={28}>This screen stopped working</Headline>
      <Muted>Your orders and money are safe, and our team has been told</Muted>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Button full onPress={() => void retry()} testID="crash-retry">
          Try again
        </Button>
        <Button tone="out" full onPress={start}>
          Go to start
        </Button>
      </View>
    </View>
  );
}

/** Keeps one screen's failure to that screen: the tabs, the order ring and live updates stay up. */
class ScreenBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  retry = async () => {
    this.setState({ error: null });
  };

  render() {
    return this.state.error ? <CrashScreen error={this.state.error} retry={this.retry} /> : this.props.children;
  }
}

/** For a navigator's screenLayout: every screen in it gets its own ScreenBoundary. */
export function guardScreen({ children }: { children: ReactNode }) {
  return <ScreenBoundary>{children}</ScreenBoundary>;
}

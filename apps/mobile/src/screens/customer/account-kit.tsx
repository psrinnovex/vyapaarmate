import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { router, type Href } from "expo-router";
import { Button, Clay, Headline, IconButton, Panel, Skeleton, Text, type ClayName } from "@/ui";
import { routes } from "@/routes";

/** The account pages' header row: back, the title, and a clay picture on the right (C23 to C30, W21). */
export function PageHead({ title, size = 26, clay, claySize = 40, backTo = routes.customer.account }: { title: string; size?: number; clay?: ClayName; claySize?: number; backTo?: Href }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <IconButton
        name="back"
        label="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
        style={{ marginLeft: -10 }}
      />
      <Headline size={size} style={{ flex: 1 }} numberOfLines={2}>
        {title}
      </Headline>
      {clay ? <Clay name={clay} size={claySize} /> : null}
    </View>
  );
}

/** A bold section label ("Upcoming", "Language"). */
export function Section({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text weight={700} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/** Three breathing blocks while the customer's orders load. */
export function Loading() {
  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      <Skeleton h={70} r={14} />
      <Skeleton h={70} r={14} />
      <Skeleton h={70} r={14} />
    </View>
  );
}

/** An empty list's panel with Sign in and Find a shop (as the website's SignInNudge). */
export function Nudge({ text, signIn = true }: { text: string; signIn?: boolean }) {
  return (
    <Panel style={{ marginTop: 16, padding: 16 }}>
      <Text size={15}>{text}</Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {signIn && (
          <Button size="sm" onPress={() => router.push(routes.customer.signIn)}>
            Sign in
          </Button>
        )}
        <Button size="sm" tone="out" onPress={() => router.navigate(routes.customer.search())}>
          Find a shop
        </Button>
      </View>
    </Panel>
  );
}

/** A bullet list (C27, C28). */
export function Bullets({ items, style }: { items: string[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 4 }, style]}>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: "row", gap: 8, paddingLeft: 8 }}>
          <Text size={15} lh={1.5}>
            •
          </Text>
          <Text size={15} lh={1.5} style={{ flex: 1 }}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}

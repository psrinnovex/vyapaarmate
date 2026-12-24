import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { router, usePathname } from "expo-router";
import { cityWords } from "@shared/cities";
import { launchDay } from "@shared/launch";
import { signOut, useAccount, useEntry, useInvited, useNow, usePlatform, VARIANT } from "@/sync";
import { routes } from "@/routes";
import { Button, Clay, Headline, Panel, Screen, Text } from "@/ui";
import { openPreRegister } from "./invited";
import { Splash } from "./splash";

const business = VARIANT === "business";

/** The screens someone the team invited comes in by, open to whoever isn't signed in. Never /sign-up: an invited person without an account gets one by signing in with their code. */
const DOORS = business ? ["/sign-in", "/code", "/forgot-password", "/register"] : ["/sign-in", "/reset-password", "/legal"];

/** Around each app's screens: until VyapaarMate opens to everyone, the opening screen covers them for whoever isn't let in. */
export function LaunchGate({ children }: { children: ReactNode }) {
  const entry = useEntry();
  const { account } = useAccount();
  const path = usePathname();
  const invited = useInvited();
  // The steps after the first are for a shop the server found on the list (src/screens/invited.tsx).
  const atDoor = DOORS.some((door) => path === door || path.startsWith(`${door}/`)) && (!path.startsWith("/register/") || !!invited || !!account);
  // Between the code and the server's word on a new account, the door stays: no flash of the splash.
  const covered = entry === "asking" ? !atDoor : entry === "shut" && (!!account || !atDoor);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} importantForAccessibility={covered ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={covered}>
        {children}
      </View>
      {covered && <View style={StyleSheet.absoluteFill}>{entry === "asking" ? <Splash /> : <OpeningSoon />}</View>}
    </View>
  );
}

/** CA13 / BA10 Opening soon: pre-register on the website, or sign in when invited. */
function OpeningSoon() {
  const { launch: { day }, served } = usePlatform();
  const { account } = useAccount();
  const now = useNow();
  const told = now ? launchDay(day, now) : null;
  const who = account?.phone ? `+91 ${account.phone.slice(0, 5)} ${account.phone.slice(5)}` : (account?.email ?? account?.name);
  return (
    <Screen
      dock={
        <>
          <Button size="lg" full onPress={openPreRegister} testID="pre-register">
            {business ? "Pre-register your shop" : "Pre-register"}
          </Button>
          {account ? (
            <Button size="lg" tone="out" full onPress={() => void signOut()} testID="opening-sign-out">
              Sign out
            </Button>
          ) : (
            <Button size="lg" tone="out" full onPress={() => router.push(business ? routes.business.signIn : routes.customer.signIn)} testID="opening-sign-in">
              Invited? Sign in
            </Button>
          )}
          {business && !account && (
            <Button tone="ghost" full onPress={() => router.push(routes.business.register)} testID="opening-register">
              Invited to set up your shop? Register it
            </Button>
          )}
        </>
      }
    >
      <Clay name={business ? "convenience_store" : "bellhop_bell"} size={96} style={{ marginTop: 52 }} />
      <Headline size={38} lh={1.05} style={{ marginTop: 24 }}>
        {told ? `Opening ${told}` : "Opening soon"}
      </Headline>
      <Text size={17} style={{ marginTop: 12 }}>
        {business
          ? `VyapaarMate Business is getting ready for shops in ${cityWords(served)}. Pre-register and we message you when it opens in your area, then help you set up your menu and link.`
          : `VyapaarMate is getting ready in ${cityWords(served)}. Pre-register and we message you when you can order and book from shops near you.`}
      </Text>
      {account && (
        <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 24 }}>
          <Text size={15} lh={1.45}>
            You are signed in as {who}, which isn&apos;t on the invited list yet. Your account stays as it is
          </Text>
        </Panel>
      )}
    </Screen>
  );
}

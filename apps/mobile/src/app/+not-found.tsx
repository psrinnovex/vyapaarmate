import { router } from "expo-router";
import { Button, Clay, Headline, Icon, Muted, Screen } from "@/ui";
import { VARIANT } from "@/sync";
import { routes } from "@/routes";

/** A link to a screen that isn't built yet, or an old link. */
export default function NotFound() {
  return (
    <Screen back backTo="/">
      {VARIANT === "customer" ? <Clay name="hourglass_not_done" size={64} style={{ marginTop: 24 }} /> : <Icon name="clock" size={40} style={{ marginTop: 24 }} />}
      <Headline size={31} style={{ marginTop: 16 }}>
        This screen is coming
      </Headline>
      <Muted style={{ marginTop: 8 }}>It isn&apos;t in this version of the app yet. Go back and carry on.</Muted>
      <Button tone="out" full style={{ marginTop: 24 }} onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.start))}>
        Go back
      </Button>
    </Screen>
  );
}

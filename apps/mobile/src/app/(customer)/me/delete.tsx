import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { phone as fmtPhone } from "@shared/sync/format";
import { Button, color, haptic, Panel, radius, Screen, Text, toast } from "@/ui";
import { codesByEmail, useAccount, useCodeRoutes } from "@/sync";
import { routes } from "@/routes";
import { Bullets, PageHead, Section } from "@/screens/customer/account-kit";
import { sendCustomerCode } from "@/screens/customer/sign-in-flow";

const LEAVING = ["I don't use it anymore", "Too many messages", "Something else"] as const;

/** C28 Delete my account: what happens, why (optional), then a fresh code and /api/v2/account/delete. */
export default function DeleteAccount() {
  const { account } = useAccount();
  const [why, setWhy] = useState<string>(LEAVING[0]);
  const [busy, setBusy] = useState(false);
  // The code goes to the account's phone; to its email while phone codes are off or it has no phone.
  const byEmail = codesByEmail(useCodeRoutes());
  const to = (byEmail ? null : account?.phone) || account?.email || null;

  const start = async () => {
    if (!account) {
      toast("Sign in first, then delete your account", { tone: "info" });
      router.push(routes.customer.signIn);
      return;
    }
    if (!to) {
      toast(byEmail ? "Your account has no email, so write to support to delete it" : "Add your phone first, so we can send a code to make sure it's you", { tone: "info" });
      if (!byEmail) router.push(routes.customer.addPhone);
      return;
    }
    setBusy(true);
    try {
      await sendCustomerCode(to, "delete");
      router.push(routes.customer.signInCode);
    } catch (error) {
      haptic.error();
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button tone="danger" size="lg" full busy={busy} onPress={start} haptic="warning">
            Send code and delete
          </Button>
          <Button tone="ghost" size="sm" full onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.customer.account))}>
            Keep my account
          </Button>
        </>
      }
    >
      <PageHead title="Delete my account" size={24} clay="wastebasket" />
      <Section style={{ marginTop: 12 }}>What happens</Section>
      <Bullets
        style={{ marginTop: 8 }}
        items={["Your profile, saved shops and consent choices are deleted", "Shops keep bills for your past orders as long as tax law requires, without your login", "You can't undo this, but you can make a new account later"]}
      />
      <Section style={{ marginTop: 16 }}>Why are you leaving? (optional)</Section>
      <View accessibilityRole="radiogroup" accessibilityLabel="Why are you leaving?" style={{ marginTop: 8, gap: 8 }}>
        {LEAVING.map((reason) => {
          const on = reason === why;
          return (
            <Pressable
              key={reason}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                haptic.select();
                setWhy(reason);
              }}
              style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.card, borderWidth: on ? 2 : 1, borderColor: on ? color.ink : color.rule, backgroundColor: color.paper }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? color.ink : "#7C847A", alignItems: "center", justifyContent: "center" }}>
                {on && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color.ink }} />}
              </View>
              <Text lh={1.35} style={{ flex: 1 }}>
                {reason}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Panel style={{ padding: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          {to ? `We send a code to ${to.includes("@") ? to : fmtPhone(to)} to make sure it's you` : "Sign in with your phone first, so we can send a code to make sure it's you"}
        </Text>
      </Panel>
    </Screen>
  );
}

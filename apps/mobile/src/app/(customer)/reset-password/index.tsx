import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Act, Button, Clay, color, Field, Headline, haptic, Icon, Panel, Reveal, Screen, Text, toast } from "@/ui";
import { requestReset, SYNC_MODE, useAccount } from "@/sync";
import { routes } from "@/routes";
import { emailPattern } from "@/screens/customer/account-data";

/**
 * C20 Reset your password: emails a link (30 minutes) that opens C20b, in the app
 * (/reset-password/new?token=...) or on the website. Same answer whether or not the email has an account.
 */
export default function ResetPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { account } = useAccount();
  const [email, setEmail] = useState(params.email ?? account?.email ?? "");
  const [tried, setTried] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sentAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt]);

  const value = email.trim();
  const problem = !value ? "Enter the email on your account" : !emailPattern.test(value) ? "That doesn't look like an email address" : "";
  const wait = sentAt ? Math.max(0, 30 - Math.floor((now - sentAt) / 1000)) : 0;
  const waitText = `0:${String(wait).padStart(2, "0")}`;

  const send = () => {
    setTried(true);
    if (problem) {
      haptic.error();
      return;
    }
    if (wait > 0) return;
    setSentAt(Date.now());
    setNow(Date.now());
    void requestReset(value.toLowerCase()).catch(() => undefined);
    toast("Reset link sent", { tone: "ok" });
  };

  return (
    <Screen back backTo="/(customer)/sign-in/email">
      <Clay name="key" size={72} style={{ marginTop: 8 }} />
      <Headline size={34} style={{ marginTop: 12 }}>
        Reset your password
      </Headline>
      <Text style={{ marginTop: 12 }}>Enter the email on your account. We send a link that works for 30 minutes.</Text>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={send}
        error={tried ? problem : ""}
        style={{ marginTop: 24 }}
      />
      <Button size="lg" full onPress={send} disabled={wait > 0} style={{ marginTop: 16 }}>
        {sentAt ? (wait > 0 ? `Send again in ${waitText}` : "Send another link") : "Send reset link"}
      </Button>
      {sentAt ? (
        <Reveal>
          <Panel style={{ marginTop: 24, padding: 16, backgroundColor: color.doneBg }}>
            <View style={{ flexDirection: "row", gap: 8 }} accessibilityLiveRegion="polite">
              <Icon name="check" size={18} color={color.leaf} style={{ marginTop: 2 }} />
              <Text size={14} lh={1.5} color={color.leaf} style={{ flex: 1 }}>
                <Text weight={700}>Link sent.</Text> Check your inbox and spam folder. Nothing arrived in 2 minutes?{" "}
                {wait > 0 ? (
                  `Send again in ${waitText}`
                ) : (
                  <Act weight={600} onPress={send}>
                    Send again
                  </Act>
                )}
              </Text>
            </View>
            {SYNC_MODE === "demo" && (
              <Text size={14} color={color.info} style={{ marginTop: 8 }}>
                Demo: no email is sent.{" "}
                <Act weight={600} onPress={() => router.push(routes.customer.newPassword(value))}>
                  Open the reset link
                </Act>
              </Text>
            )}
          </Panel>
        </Reveal>
      ) : null}
      <Text size={15} style={{ marginTop: 24 }}>
        Signed up with your phone? You don&apos;t need a password.{" "}
        <Act weight={700} onPress={() => router.dismissTo(routes.customer.signIn)}>
          Use a code instead
        </Act>
      </Text>
    </Screen>
  );
}

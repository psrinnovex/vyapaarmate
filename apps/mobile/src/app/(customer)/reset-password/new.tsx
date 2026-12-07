import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Clay, color, ErrorText, Field, Headline, haptic, IconButton, Muted, Panel, Screen, Text, toast } from "@/ui";
import { resetPassword, SYNC_MODE, useAccount } from "@/sync";
import { routes } from "@/routes";
import { passwordStrength } from "@/screens/customer/account-data";

/**
 * C20b Choose a new password, opened by the email's link (the app's deep link
 * .../reset-password/new?token=...&email=...). The server signs this phone in with an app token
 * and signs out every other device.
 */
export default function NewPassword() {
  const { token, email: given } = useLocalSearchParams<{ token?: string; email?: string }>();
  const { account } = useAccount();
  const email = given || account?.email || "your account";
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const againRef = useRef<TextInput>(null);
  const strength = passwordStrength(password);
  const errors = {
    password: password.length < 10 ? "Use at least 10 characters" : "",
    again: !again ? "Type the password again" : again !== password ? "The two passwords don't match" : "",
  };

  const home = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace(routes.customer.home);
  };

  const submit = async () => {
    setTried(true);
    setFailure("");
    if (errors.password || errors.again) {
      haptic.error();
      if (!errors.password) againRef.current?.focus();
      return;
    }
    if (SYNC_MODE === "remote" && !token) {
      haptic.error();
      setFailure("Open the link from the email again; this page needs it");
      return;
    }
    setBusy(true);
    try {
      const result = await resetPassword(token ?? "", password);
      haptic.success();
      if (result.signedIn) {
        toast("Password saved. You're signed in.", { tone: "ok" });
        home();
      } else {
        toast("Password saved. Sign in with it now.", { tone: "ok" });
        router.replace(routes.customer.signInEmail);
      }
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
      setBusy(false);
    }
  };

  const eye = <IconButton name="eye" label={show ? "Hide password" : "Show password"} onPress={() => setShow(!show)} size={20} style={{ marginRight: -12 }} />;
  const barColor = strength.score <= 1 ? color.alert : strength.score === 2 ? color.pending : color.leaf;

  return (
    <Screen
      back={router.canGoBack()}
      backTo="/(customer)/sign-in/email"
      dock={
        <Button size="lg" full busy={busy} onPress={submit} haptic="none">
          Save and sign in
        </Button>
      }
    >
      <Clay name="locked" size={72} style={{ marginTop: 8 }} />
      <Headline size={34} style={{ marginTop: 16 }}>
        Choose a new password
      </Headline>
      <Muted style={{ marginTop: 12 }}>For {email}</Muted>
      <Field
        label="New password"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry={!show}
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        next={againRef}
        error={tried ? errors.password : ""}
        post={eye}
        style={{ marginTop: 24 }}
      />
      <View style={{ flexDirection: "row", gap: 4, marginTop: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= strength.score ? barColor : color.rule }} />
        ))}
      </View>
      <Muted size={14} style={{ marginTop: 4 }} accessibilityLiveRegion="polite">
        {strength.word ? `${strength.word} At least 10 characters; a phrase works well.` : "At least 10 characters; a phrase works well"}
      </Muted>
      <Field
        ref={againRef}
        label="Type it again"
        value={again}
        onChangeText={setAgain}
        placeholder="••••••••"
        secureTextEntry={!show}
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        returnKeyType="done"
        onSubmitEditing={submit}
        error={tried || (again && again.length >= password.length) ? errors.again : ""}
        post={eye}
        style={{ marginTop: 16 }}
      />
      <Panel style={{ padding: 16, marginTop: 20 }}>
        <Text size={14} lh={1.5}>
          Saving signs you out on your other phones and computers
        </Text>
      </Panel>
      {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
    </Screen>
  );
}

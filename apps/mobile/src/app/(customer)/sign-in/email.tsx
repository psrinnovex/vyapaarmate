import { useRef, useState } from "react";
import type { TextInput } from "react-native";
import { router } from "expo-router";
import { Act, Button, Clay, ErrorText, Field, Headline, haptic, IconButton, Panel, Screen, Text, toast } from "@/ui";
import { codesByEmail, passwordSignIn, useCodeRoutes } from "@/sync";
import { routes } from "@/routes";
import { useLeaveSignIn } from "@/screens/customer/account-actions";
import { emailPattern } from "@/screens/customer/account-data";

/** C18b Sign in with email and password (accounts made before phone sign-in). No phone yet: add one next. */
export default function SignInEmail() {
  // Phone codes off: no phone can be added yet, so an account without one goes straight in.
  const phoneCodesOff = codesByEmail(useCodeRoutes());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const passwordRef = useRef<TextInput>(null);
  const leave = useLeaveSignIn();
  const errors = {
    email: !email.trim() ? "Enter your email" : !emailPattern.test(email.trim()) ? "That doesn't look like an email address" : "",
    password: !password ? "Enter your password" : password.length < 8 ? "Passwords here have at least 8 characters" : "",
  };

  const submit = async () => {
    setTried(true);
    setFailure("");
    if (errors.email || errors.password) {
      haptic.error();
      if (!errors.email) passwordRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const account = await passwordSignIn(email.trim().toLowerCase(), password, "customer");
      haptic.success();
      if (account.phone || phoneCodesOff) {
        toast("Signed in", { tone: "ok" });
        leave();
      } else {
        toast("Signed in. Add your phone number once, so you can use a code next time.", { tone: "ok", ms: 4500 });
        router.replace(routes.customer.addPhone);
      }
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
      setBusy(false);
      passwordRef.current?.focus();
    }
  };

  return (
    <Screen back backTo="/(customer)/sign-in">
      <Clay name="envelope" size={68} style={{ marginTop: 8 }} />
      <Headline size={34} style={{ marginTop: 12 }}>
        Sign in with email
      </Headline>
      <Text style={{ marginTop: 12 }}>For accounts made with an email before phone sign-in arrived</Text>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        next={passwordRef}
        error={tried ? errors.email : ""}
        style={{ marginTop: 24 }}
      />
      <Field
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (failure) setFailure("");
        }}
        placeholder="••••••••"
        secureTextEntry={!show}
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={submit}
        error={tried ? errors.password : ""}
        post={<IconButton name="eye" label={show ? "Hide password" : "Show password"} onPress={() => setShow(!show)} size={20} style={{ marginRight: -12 }} />}
        style={{ marginTop: 16 }}
      />
      <Text size={15} style={{ marginTop: 12 }}>
        <Act weight={700} onPress={() => router.push(routes.customer.resetPassword(emailPattern.test(email.trim()) ? email.trim() : undefined))}>
          Forgot password?
        </Act>
      </Text>
      {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
      <Button size="lg" full busy={busy} onPress={submit} style={{ marginTop: 24 }}>
        Sign in
      </Button>
      <Panel style={{ padding: 16, marginTop: 20 }}>
        <Text size={14} lh={1.5}>
          After you sign in we ask you to add your phone number once, so you can use the code next time
        </Text>
      </Panel>
    </Screen>
  );
}

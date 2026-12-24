import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { cleanPhone, phonePattern } from "@shared/sync/model";
import { Act, Button, ErrorText, Field, FieldPrefix, Headline, haptic, Icon, IconButton, Panel, Screen, Seg, Text, toast } from "@/ui";
import { codesByEmail, passwordSignIn, SYNC_MODE, useClosed, useCodeRoutes } from "@/sync";
import { routes } from "@/routes";
import { formatPhoneInput, sendBusinessCode } from "@/screens/business/sign-in-flow";
import { openPreRegister } from "@/screens/invited";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * BA02 Sign in (business): a code to the mobile number the owner added (BA02c next), or email and
 * password (BA02b). Real API in remote mode; any number and code in the demo.
 */
export default function SignIn() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState(params.mode === "email" ? 1 : 0);
  // Until WhatsApp is set up, the sign-in code goes to the email on the account.
  const codeRoutes = useCodeRoutes();
  // Someone on the team with no mobile number gets the code by email instead.
  const [viaEmail, setViaEmail] = useState(false);
  const emailCodes = SYNC_MODE === "demo" || !!codeRoutes?.email;
  const byEmail = codesByEmail(codeRoutes) || (viaEmail && emailCodes);
  // Before launch a new shop starts from its invitation, on the opening screen.
  const closed = useClosed();
  const canSwitch = !codesByEmail(codeRoutes) && !!codeRoutes?.phone && emailCodes;
  return (
    <Screen
      pad={[48, 16, 0]}
      back={router.canGoBack()}
      dock={
        closed ? (
          <Text size={15} center>
            Not on VyapaarMate yet?{" "}
            <Act weight={700} onPress={openPreRegister}>
              Pre-register your shop
            </Act>
          </Text>
        ) : (
          <Text size={15} center>
            New shop?{" "}
            <Act weight={700} onPress={() => router.push(routes.business.register)}>
              Register
            </Act>
          </Text>
        )
      }
    >
      <Headline size={40} style={{ marginTop: router.canGoBack() ? 8 : 52 }}>
        Sign in
      </Headline>
      <Seg items={byEmail ? ["Email code", "Password"] : ["Phone code", "Email"]} index={mode} onChange={setMode} label="Sign in with" style={{ marginTop: 20 }} />
      {mode === 0 ? <PhoneForm key={byEmail ? "email" : "phone"} byEmail={byEmail} onSwitch={canSwitch ? () => setViaEmail(!viaEmail) : undefined} /> : <EmailForm />}
      <Panel style={{ paddingVertical: 14, paddingHorizontal: 16, marginTop: 22, flexDirection: "row", gap: 10 }}>
        <Icon name="lock" size={18} style={{ marginTop: 2 }} />
        <Text size={14} lh={1.5} style={{ flex: 1 }}>
          Your shop never asks for your UPI PIN or bank password, and neither do we.
        </Text>
      </Panel>
    </Screen>
  );
}

/** A code to the number the owner added, or to the account's email (phone codes off, or no number). */
function PhoneForm({ byEmail, onSwitch }: { byEmail: boolean; onSwitch?: () => void }) {
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const problem = byEmail
    ? emailPattern.test(email.trim())
      ? ""
      : "Enter the email on your account, like name@gmail.com."
    : phonePattern.test(cleanPhone(phone))
      ? ""
      : "Enter your 10-digit mobile number.";

  const send = async () => {
    setTried(true);
    setFailure("");
    if (problem) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      const sent = await sendBusinessCode(byEmail ? email : phone);
      toast(`Code sent to ${byEmail ? sent.phone : `+91 ${formatPhoneInput(sent.phone)}`}`, { tone: "ok" });
      router.push(routes.business.code);
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {byEmail ? (
        <Field
          label="Email on your account"
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (failure) setFailure("");
          }}
          placeholder="name@gmail.com"
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={send}
          error={failure || (tried ? problem : "")}
          style={{ marginTop: 18 }}
          testID="email"
        />
      ) : (
        <Field
          label="Mobile number"
          value={phone}
          onChangeText={(text) => {
            setPhone(formatPhoneInput(text));
            if (failure) setFailure("");
          }}
          pre={<FieldPrefix>+91</FieldPrefix>}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel-national"
          maxLength={11}
          returnKeyType="send"
          onSubmitEditing={send}
          error={failure || (tried ? problem : "")}
          hint="Owners, managers and staff all sign in with the number the owner added."
          style={{ marginTop: 18 }}
          testID="phone"
        />
      )}
      {onSwitch ? (
        <Text size={15} style={{ marginTop: 12 }}>
          <Act weight={600} onPress={onSwitch}>
            {byEmail ? "Use my mobile number instead" : "No mobile number? Get the code by email"}
          </Act>
        </Text>
      ) : null}
      <Button size="lg" full busy={busy} onPress={send} style={{ marginTop: 18 }} testID="send-code">
        Send code
      </Button>
      {SYNC_MODE === "demo" && (
        <Text size={13} muted style={{ marginTop: 8 }}>
          Demo: any mobile number and any 6 digits work.
        </Text>
      )}
    </>
  );
}

function EmailForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const passwordRef = useRef<TextInput>(null);
  const emailProblem = emailPattern.test(email.trim()) ? "" : "Enter the email you registered with, like name@gmail.com.";
  const passwordProblem = password.length >= 8 ? "" : "Your password has at least 8 characters.";

  const submit = async () => {
    setTried(true);
    setFailure("");
    if (emailProblem || passwordProblem) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      const account = await passwordSignIn(email.trim().toLowerCase(), password, "business");
      haptic.success();
      toast(`Signed in as ${account.name || "the owner"}`, { tone: "ok" });
      router.replace(routes.business.chooseShop);
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
      setBusy(false);
    }
  };

  return (
    <>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        next={passwordRef}
        error={tried ? emailProblem : ""}
        style={{ marginTop: 18 }}
      />
      <Field
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry={!show}
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={submit}
        error={tried ? passwordProblem : ""}
        post={<IconButton name="eye" label={show ? "Hide password" : "Show password"} onPress={() => setShow(!show)} size={20} style={{ marginRight: -12 }} />}
        style={{ marginTop: 14 }}
      />
      <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 12 }}>
        <Text size={15}>
          <Act weight={700} onPress={() => router.push(routes.business.resetPassword(emailProblem ? undefined : email.trim().toLowerCase()))}>
            Forgot password?
          </Act>
        </Text>
      </View>
      <Button size="lg" full busy={busy} onPress={submit} style={{ marginTop: 20 }}>
        Sign in
      </Button>
      {failure ? (
        <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText>
      ) : null}
      <Text size={13} muted style={{ marginTop: 12 }}>
        After 8 wrong tries in 15 minutes, sign-in pauses for 15 minutes
      </Text>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Act, Button, ErrorText, Field, Headline, haptic, IconButton, Num, Panel, Screen, Text, toast } from "@/ui";
import { requestReset, resetPassword } from "@/sync";
import { routes } from "@/routes";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The reset token from a pasted link (…/reset-password/new?token=…) or the code on its own. */
function tokenFrom(text: string) {
  const fromLink = text.match(/[?&]token=([^&\s#]+)/);
  return (fromLink ? decodeURIComponent(fromLink[1]) : text).trim();
}

/**
 * BA09 Reset your password. The server emails a link (30 minutes) rather than a 6-digit code: open
 * it on this phone (it lands here with the code filled in) or paste it. Then the new password,
 * twice. Saving signs every other device out.
 */
export default function ResetPassword() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [sentAt, setSentAt] = useState<number | null>(() => (params.token ? Date.now() : null));
  const [code, setCode] = useState(params.token ?? "");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const passwordRef = useRef<TextInput>(null);
  const againRef = useRef<TextInput>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const emailProblem = emailPattern.test(email.trim()) ? "" : "Enter the email you registered with, like name@gmail.com";
  const codeProblem = tokenFrom(code).length >= 8 ? "" : "Paste the link or the code from the email";
  const passwordProblem = password.length >= 8 ? "" : "Use at least 8 characters";
  const againProblem = again === password ? "" : "The two passwords don't match";
  const wait = sentAt ? Math.max(0, 30 - Math.floor((now - sentAt) / 1000)) : 0;

  const send = async () => {
    setTried(true);
    if (emailProblem) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      await requestReset(email.trim().toLowerCase());
      setSentAt(Date.now());
      setTried(false);
      toast(`If ${email.trim()} has an account, a reset link is on its way. It works for 30 minutes.`, { tone: "ok", ms: 5000 });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setTried(true);
    setFailure("");
    if (codeProblem || passwordProblem || againProblem) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      const result = await resetPassword(tokenFrom(code), password);
      haptic.success();
      if (result.signedIn) {
        toast("Password saved. You're signed in.", { tone: "ok" });
        router.replace(routes.business.chooseShop);
      } else {
        toast("Password saved. Sign in with it now.", { tone: "ok" });
        router.replace(routes.business.signInEmail);
      }
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
      setBusy(false);
    }
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      back
      backTo={routes.business.signIn as string}
      dock={
        <Button size="lg" full busy={busy} onPress={sentAt ? save : send} haptic="none" testID="reset-submit">
          {sentAt ? "Save new password" : "Send reset link"}
        </Button>
      }
    >
      <Headline size={32} style={{ marginTop: 8 }}>
        Reset your password
      </Headline>
      {!sentAt ? (
        <>
          <Text style={{ marginTop: 8 }}>We&apos;ll email a link to choose a new password. It works for 30 minutes.</Text>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={send}
            error={tried ? emailProblem : ""}
            style={{ marginTop: 16 }}
          />
        </>
      ) : (
        <>
          <Text style={{ marginTop: 8 }}>
            We sent a reset link to <Text weight={600}>{email.trim() || "your email"}</Text>. Open it on this phone, or paste the link here.
          </Text>
          <Field
            label="Link or code from the email"
            value={code}
            onChangeText={(t) => {
              setCode(t);
              setFailure("");
            }}
            placeholder="https://… or the code"
            autoCapitalize="none"
            autoCorrect={false}
            next={passwordRef}
            error={tried ? codeProblem : ""}
            style={{ marginTop: 16 }}
          />
          <Text size={14} muted style={{ marginTop: 8 }}>
            {wait > 0 ? (
              <>
                Send again in <Num size={15} color="#000">0:{String(wait).padStart(2, "0")}</Num>
              </>
            ) : (
              <>
                Didn&apos;t get it?{" "}
                <Act onPress={send} color="#000">
                  Send again
                </Act>
              </>
            )}
          </Text>
          <Field
            ref={passwordRef}
            label="New password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!show}
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            next={againRef}
            error={tried ? passwordProblem : ""}
            post={<IconButton name="eye" label={show ? "Hide password" : "Show password"} onPress={() => setShow(!show)} size={20} style={{ marginRight: -12 }} />}
            style={{ marginTop: 16 }}
          />
          <Field
            ref={againRef}
            label="Type it again"
            value={again}
            onChangeText={setAgain}
            secureTextEntry={!show}
            textContentType="newPassword"
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={save}
            error={tried && !passwordProblem ? againProblem : ""}
            post={<IconButton name="eye" label={show ? "Hide password" : "Show password"} onPress={() => setShow(!show)} size={20} style={{ marginRight: -12 }} />}
            style={{ marginTop: 16 }}
          />
          <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
            <Text size={14} lh={1.5}>
              This signs you out everywhere else, including staff phones that used your login. Staff with their own login stay signed in.
            </Text>
          </Panel>
        </>
      )}
      {failure ? (
        <View style={{ marginTop: 8 }}>
          <ErrorText>{failure}</ErrorText>
        </View>
      ) : null}
    </Screen>
  );
}

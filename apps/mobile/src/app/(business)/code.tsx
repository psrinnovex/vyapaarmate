import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { Act, Button, ErrorText, Headline, haptic, Num, Otp, Panel, Screen, Text, toast, type OtpHandle } from "@/ui";
import { confirmCode, SYNC_MODE } from "@/sync";
import { routes } from "@/routes";
import { clearPendingCode, formatPhoneInput, pendingCode, sendBusinessCode } from "@/screens/business/sign-in-flow";

/**
 * BA02c Enter the code (business): six boxes that check themselves when full, a resend timer, and
 * "Verify and sign in" riding above the keyboard. In development the server's code is shown.
 */
export default function Code() {
  const [sent, setSent] = useState(pendingCode);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const otp = useRef<OtpHandle>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!sent) return <Redirect href={routes.business.signIn} />;
  const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1000));
  // While phone codes are off the code went to the account's email.
  const byEmail = sent.phone.includes("@");
  const phone = byEmail ? sent.phone : `+91 ${formatPhoneInput(sent.phone)}`;

  const verify = async (value = code) => {
    if (busy) return;
    if (value.length !== 6) {
      setFailure("Enter all 6 digits of the code.");
      haptic.error();
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      const account = await confirmCode(byEmail ? { otpId: sent.otpId, email: sent.phone, code: value, purpose: "business" } : { otpId: sent.otpId, phone: sent.phone, code: value, purpose: "business" });
      haptic.success();
      clearPendingCode();
      toast(`Signed in as ${account.name || "the owner"}`, { tone: "ok" });
      if (router.canDismiss()) router.dismissAll();
      router.replace(routes.business.chooseShop);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "That code didn't work. Try again.");
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      setSent(await sendBusinessCode(sent.phone));
      otp.current?.clear();
      setFailure("");
      toast(`A new code is on its way to ${phone}`, { tone: "ok" });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      back
      backTo="/(business)/sign-in"
      dock={
        <Button size="lg" full busy={busy} onPress={() => verify()} haptic="none" testID="verify">
          Verify and sign in
        </Button>
      }
    >
      <Headline size={36} style={{ marginTop: 8 }}>
        Enter the code
      </Headline>
      <Text style={{ marginTop: 10 }}>
        We sent a 6-digit code to <Text weight={700}>{phone}</Text>.
      </Text>
      <Otp
        ref={otp}
        autoFocus
        error={Boolean(failure)}
        onChange={(value) => {
          setCode(value);
          if (failure) setFailure("");
        }}
        onComplete={(value) => void verify(value)}
        style={{ marginTop: 22 }}
      />
      {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
      <Text size={14} muted style={{ marginTop: 12 }}>
        {wait > 0 ? (
          <>
            Resend in{" "}
            <Num size={15} color="#000">
              {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, "0")}
            </Num>
            .{" "}
          </>
        ) : (
          <>
            Didn&apos;t get it?{" "}
            <Act onPress={resend} color="#000">
              Send again
            </Act>
            .{" "}
          </>
        )}
        Wrong number?{" "}
        <Act onPress={() => router.back()} color="#000">
          Change it
        </Act>
      </Text>
      {sent.devCode ? (
        <Text size={13} muted style={{ marginTop: 8 }} testID="dev-code">
          Testing: your code is {sent.devCode}.
        </Text>
      ) : SYNC_MODE === "demo" ? (
        <Text size={13} muted style={{ marginTop: 8 }}>
          Demo: any 6 digits work.
        </Text>
      ) : null}
      <Panel style={{ paddingVertical: 14, paddingHorizontal: 16, marginTop: 20 }}>
        <Text size={14} lh={1.5}>
          New phone? We tell the owner that someone signed in on a new device.
        </Text>
      </Panel>
    </Screen>
  );
}

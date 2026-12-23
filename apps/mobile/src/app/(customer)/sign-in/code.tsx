import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { phone as fmtPhone } from "@shared/sync/format";
import { Act, Button, color, ErrorText, Headline, haptic, Num, Otp, Panel, Screen, Text, toast, type OtpHandle } from "@/ui";
import { confirmCode, deleteAccount, SYNC_MODE, unregisterPushToken } from "@/sync";
import { routes } from "@/routes";
import { useLeaveSignIn } from "@/screens/customer/account-actions";
import { clearProfile } from "@/screens/customer/profile";
import { forgetCustomer } from "@/screens/customer/store";
import { clearPendingCode, codeTarget, pendingCode, sendCustomerCode } from "@/screens/customer/sign-in-flow";

/**
 * The code for signing in (C18), making an account (C19), adding a phone (C18 ?add=phone) and
 * deleting the account (C28): board C07 in its sign-in form. Six boxes that check themselves when
 * full, a resend timer, and the action riding above the keyboard. Development servers show the code.
 */
export default function Code() {
  const [sent, setSent] = useState(pendingCode);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const otp = useRef<OtpHandle>(null);
  const leave = useLeaveSignIn();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!sent) {
    return (
      <Screen back backTo="/(customer)/sign-in">
        <Headline size={36} style={{ marginTop: 16 }}>
          Enter the code
        </Headline>
        <Text style={{ marginTop: 12 }}>No code is waiting. Start again with your number.</Text>
        <Button size="lg" full onPress={() => router.replace(routes.customer.signIn)} style={{ marginTop: 16 }}>
          Sign in with your phone
        </Button>
      </Screen>
    );
  }

  const deleting = sent.for === "delete";
  const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1000));

  const verify = async (value = code) => {
    if (busy) return;
    if (value.length !== 6) {
      setFailure("Enter all 6 digits of the code");
      haptic.error();
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      const account = await confirmCode(
        sent.byEmail
          ? { otpId: sent.otpId, email: sent.email, code: value, purpose: "customer", name: sent.name }
          : { otpId: sent.otpId, phone: sent.phone, code: value, purpose: "customer", name: sent.name, email: sent.email || undefined }
      );
      clearPendingCode();
      if (deleting) {
        await unregisterPushToken();
        await deleteAccount();
        clearProfile();
        forgetCustomer();
        haptic.success();
        toast("Your account is deleted. Shops keep bills for past orders, without your login.", { tone: "ok", ms: 5000 });
        if (router.canDismiss()) router.dismissAll();
        router.replace(routes.customer.home);
        return;
      }
      haptic.success();
      toast(sent.for === "signup" ? "Account created" : `Signed in${account.name ? ` as ${account.name}` : ""}`, { tone: "ok" });
      leave();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "That code didn't work. Try again.");
      otp.current?.clear();
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      setSent(await sendCustomerCode(codeTarget(sent), sent.for, { name: sent.name, email: sent.email }));
      otp.current?.clear();
      setFailure("");
      toast("A new code is on its way", { tone: "ok" });
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };

  return (
    <Screen
      back
      backTo="/(customer)/sign-in"
      dock={
        <Button size="lg" full tone={deleting ? "danger" : "signal"} busy={busy} onPress={() => verify()} haptic="none" testID="verify">
          {deleting ? "Delete my account" : "Verify"}
        </Button>
      }
    >
      <Headline size={36} style={{ marginTop: 16 }}>
        Enter the code
      </Headline>
      <Text style={{ marginTop: 12 }}>
        We sent a 6-digit code to <Text weight={700}>{sent.byEmail ? sent.email : fmtPhone(sent.phone)}</Text>
        {sent.byEmail ? ". Check the spam folder too. " : " on WhatsApp. "}
        <Act weight={600} onPress={() => router.back()}>
          {sent.byEmail ? "Change email" : "Change number"}
        </Act>
      </Text>
      <Otp
        ref={otp}
        autoFocus
        height={60}
        fontSize={30}
        label="6-digit code"
        error={Boolean(failure)}
        onChange={(value) => {
          setCode(value);
          if (failure && value.length < 6) setFailure("");
        }}
        onComplete={(value) => void verify(value)}
        style={{ marginTop: 28 }}
      />
      {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
      <Text size={15} muted style={{ marginTop: 16 }} accessibilityLiveRegion="polite">
        {wait > 0 ? (
          <>
            Resend the code in{" "}
            <Num size={17} color={color.ink}>
              {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, "0")}
            </Num>
          </>
        ) : (
          <Act weight={600} color={color.ink} onPress={resend}>
            Send a new code
          </Act>
        )}
      </Text>
      {sent.devCode ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.infoBg }}>
          <Text size={14} color={color.info} testID="dev-code">
            Testing: your code is{" "}
            <Num size={16} color={color.info}>
              {sent.devCode}
            </Num>
          </Text>
        </Panel>
      ) : SYNC_MODE === "demo" ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.infoBg }}>
          <Text size={14} color={color.info}>
            Demo: no message is sent. Any 6 digits work.
          </Text>
        </Panel>
      ) : null}
      <Panel style={{ marginTop: 16, padding: 16 }}>
        <Text size={14} lh={1.5}>
          {deleting
            ? "Entering the code deletes your account on this phone and every other device"
            : sent.byEmail
              ? "You only do this once on this phone. It keeps your orders safe, because only you can open them."
              : "You only do this once on this phone. It keeps your order history safe, because nobody else can order with your number."}
        </Text>
      </Panel>
    </Screen>
  );
}

import { forwardRef, useRef, useState } from "react";
import { View } from "react-native";
import { Act, Arrive, Chip, ErrorText, Headline, haptic, IconButton, Muted, Otp, Panel, Screen, Text, toast, type OtpHandle } from "@/ui";
import { codesByEmail, confirmCode, confirmEmailCode, requestCode, requestEmailCode, SYNC_MODE, useCodeRoutes } from "@/sync";
import { routes } from "@/routes";
import { cleanMobile, fmtMobile } from "@/screens/business/checks";
import { DockButton, goBack, StepBar } from "@/screens/business/forms";
import { JoinLoading, useCountdown, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";
import { codesVerified } from "@/screens/business/join/logic";

const DEMO_PHONE_CODE = "481920";
const DEMO_EMAIL_CODE = "370415";
const remote = SYNC_MODE === "remote";

/**
 * B02 Check your phone and email. The phone code (purpose "join") signs the owner in, a new
 * account on first use; then the email code is sent and checked. Both must match to go on.
 */
export default function RegisterVerify() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [left, setLeft] = useCountdown(45);
  const phoneBox = useRef<OtpHandle>(null);
  const emailBox = useRef<OtpHandle>(null);
  // Phone codes off: the email code signs the owner in, and the number waits for the team's check.
  const byEmail = codesByEmail(useCodeRoutes());
  if (!loaded) return <JoinLoading />;

  /** Once the last code needed is verified, the owner goes straight on to step 3. */
  const verified = (patch: { phoneOk: true } | { emailOk: true }) => {
    joinStore.set(patch);
    if (codesVerified(joinStore.get(), byEmail)) goStep(routes.business.join.shop);
  };

  const sendEmailCode = () =>
    requestEmailCode(joinStore.get().email.trim().toLowerCase())
      .then((sent) => joinStore.set({ emailOtp: { otpId: sent.otpId, devCode: sent.devCode } }))
      .catch((error: Error) => setEmailErr(error.message));

  const checkPhone = async (typed: string): Promise<string | null> => {
    if (!remote) return typed === DEMO_PHONE_CODE ? null : "That code is not right. Check the message and try again.";
    const now = joinStore.get();
    if (!now.phoneOtp) return "Ask for a new code: go back and press Send code.";
    try {
      await confirmCode({ otpId: now.phoneOtp.otpId, phone: cleanMobile(now.phone), code: typed, purpose: "join", name: now.owner.trim() });
      void sendEmailCode();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "That code didn't work. Try again.";
    }
  };

  const checkEmail = async (typed: string): Promise<string | null> => {
    if (!remote) return typed === DEMO_EMAIL_CODE ? null : "That code is not right. Check the message and try again.";
    const now = joinStore.get();
    if (!now.emailOtp) return "The email code is still on its way.";
    try {
      if (byEmail) await confirmCode({ otpId: now.emailOtp.otpId, email: now.email.trim().toLowerCase(), code: typed, purpose: "join", name: now.owner.trim() });
      else await confirmEmailCode(now.emailOtp.otpId, now.email.trim().toLowerCase(), typed);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "That code didn't work. Try again.";
    }
  };

  const resend = async () => {
    setLeft(45);
    if (!remote) return toast("New codes sent", { tone: "ok" });
    const now = joinStore.get();
    try {
      if (byEmail) {
        if (!now.emailOk) {
          const sent = await requestCode(now.email.trim().toLowerCase(), "join");
          joinStore.set({ emailOtp: { otpId: sent.otpId, devCode: sent.devCode } });
        }
        toast("New code sent", { tone: "ok" });
        return;
      }
      if (!now.phoneOk) {
        const sent = await requestCode(cleanMobile(now.phone), "join");
        joinStore.set({ phoneOtp: { otpId: sent.otpId, devCode: sent.devCode } });
      }
      if (now.phoneOk && !now.emailOk) await sendEmailCode();
      toast("New code sent", { tone: "ok" });
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad", ms: 5000 });
    }
  };

  const submit = () => {
    const p = d.phoneOk || byEmail ? null : "Type the 6-digit code we sent by SMS.";
    const e = d.emailOk ? null : "Type the 6-digit code we sent to your email.";
    setPhoneErr(p);
    setEmailErr(e);
    if (p || e) {
      haptic.error();
      (p ? phoneBox : emailBox).current?.focus();
      return;
    }
    goStep(routes.business.join.shop);
  };

  const testing = remote
    ? [d.phoneOtp?.devCode && !d.phoneOk ? `Testing: SMS code ${d.phoneOtp.devCode}.` : "", d.emailOtp?.devCode && !d.emailOk ? `Email code ${d.emailOtp.devCode}.` : ""].filter(Boolean).join(" ")
    : `Demo: the codes are ${DEMO_PHONE_CODE} (SMS) and ${DEMO_EMAIL_CODE} (email).`;
  const emailWaiting = remote && !byEmail && !d.emailOtp && !d.emailOk ? (d.phoneOk ? `Sending a code to ${d.email}…` : "We email you a code once your phone number is checked.") : null;

  return (
    <Screen dock={<DockButton onPress={submit}>Verify and continue</DockButton>}>
      <IconButton name="back" label="Back" onPress={() => goBack(routes.business.register)} style={{ marginLeft: -10 }} />
      <Muted size={14} weight={600} style={{ marginTop: 2 }}>
        Step 2 of 8
      </Muted>
      <StepBar n={2} style={{ marginTop: 6 }} />
      <Headline size={32} style={{ marginTop: 14 }}>
        {byEmail ? "Check your email" : "Check your phone and email"}
      </Headline>
      {byEmail ? (
        <Muted size={14} style={{ marginTop: 8 }}>
          The VyapaarMate team checks {fmtMobile(d.phone)} before your shop goes live.
        </Muted>
      ) : (
        <CodeBox
          ref={phoneBox}
          label="6-digit code sent by SMS"
          sentTo={fmtMobile(d.phone)}
          known={remote ? "" : DEMO_PHONE_CODE}
          ok={d.phoneOk}
          autoFocus={!d.phoneOk}
          check={checkPhone}
          onOk={() => verified({ phoneOk: true })}
          error={phoneErr}
          setError={setPhoneErr}
        />
      )}
      {emailWaiting ? (
        <View style={{ marginTop: 18 }}>
          <Text weight={600}>6-digit code sent by email</Text>
          <Muted size={14} style={{ marginTop: 6 }}>
            {emailWaiting}
          </Muted>
          {emailErr ? <ErrorText style={{ marginTop: 6 }}>{emailErr}</ErrorText> : null}
        </View>
      ) : (
        <CodeBox
          ref={emailBox}
          label="6-digit code sent by email"
          sentTo={d.email}
          known={remote ? "" : DEMO_EMAIL_CODE}
          ok={d.emailOk}
          autoFocus={byEmail && !d.emailOk}
          check={checkEmail}
          onOk={() => verified({ emailOk: true })}
          error={emailErr}
          setError={setEmailErr}
        />
      )}
      <Text size={14} muted style={{ marginTop: 10 }} accessibilityLiveRegion="polite">
        Didn&apos;t get it? Check spam, or{" "}
        {left > 0 ? (
          <>
            <Text weight={600} style={{ textDecorationLine: "underline" }}>
              send again
            </Text>{" "}
            in 0:{String(left).padStart(2, "0")}.
          </>
        ) : (
          <Act onPress={() => void resend()}>send again</Act>
        )}
      </Text>
      <Panel style={{ paddingVertical: 14, paddingHorizontal: 16, marginTop: 18 }}>
        <Text size={14} lh={1.5}>
          You can stop any time; we save what you&apos;ve filled.
        </Text>
        {testing ? (
          <Muted size={14} lh={1.5} testID="dev-code">
            {testing}
          </Muted>
        ) : null}
      </Panel>
    </Screen>
  );
}

/** One code: who it went to, a Verified chip once it matches, the six boxes and what went wrong. */
const CodeBox = forwardRef<
  OtpHandle,
  {
    label: string;
    sentTo: string;
    /** The code to show once it matched, when this screen opens again. */
    known: string;
    ok: boolean;
    autoFocus?: boolean;
    check: (typed: string) => Promise<string | null>;
    onOk: () => void;
    error: string | null;
    setError: (e: string | null) => void;
  }
>(function CodeBox({ label, sentTo, known, ok, autoFocus, check, onOk, error, setError }, ref) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const inner = useRef<OtpHandle>(null);
  const run = async (typed: string) => {
    if (busy || ok) return;
    setBusy(true);
    const problem = await check(typed);
    setBusy(false);
    if (!problem) {
      setError(null);
      haptic.success();
      onOk();
      return;
    }
    setError(problem);
    inner.current?.clear();
    setCode("");
  };
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <Text weight={600}>Code sent to {sentTo}</Text>
        {ok && (
          <Arrive from="fade">
            <Chip tone="ok" icon="check">
              Verified
            </Chip>
          </Arrive>
        )}
      </View>
      {/* Verified with a code we can't show again (a real one): the chip says it all, no empty boxes */}
      {ok && !code && !known ? null : (
      <View pointerEvents={ok ? "none" : "auto"}>
      <Otp
        ref={(handle) => {
          inner.current = handle;
          if (typeof ref === "function") ref(handle);
          else if (ref) ref.current = handle;
        }}
        label={label}
        value={ok && !code ? known : code}
        onChange={(typed) => {
          setCode(typed);
          if (typed.length < 6 && error) setError(null);
        }}
        onComplete={(typed) => void run(typed)}
        error={Boolean(error)}
        autoFocus={autoFocus}
        height={56}
        fontSize={28}
        style={{ marginTop: 10 }}
      />
      </View>
      )}
      {error ? <ErrorText style={{ marginTop: 6 }}>{error}</ErrorText> : null}
    </View>
  );
});

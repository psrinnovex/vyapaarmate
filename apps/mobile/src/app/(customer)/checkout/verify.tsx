import { useRef, useState } from "react";
import { router } from "expo-router";
import { phone as fmtPhone } from "@shared/sync/format";
import { Act, Button, color, ErrorText, Headline, haptic, Num, Otp, Panel, Screen, Text, toast, type OtpHandle } from "@/ui";
import { confirmCode, SYNC_MODE, useClock } from "@/sync";
import { routes } from "@/routes";
import { codeTarget, sendCode } from "@/screens/customer/actions";
import { Empty, goBack } from "@/screens/customer/kit";
import { getShopState, update, useShopState } from "@/screens/customer/store";

/**
 * C07 Enter the code (checkout): six boxes that check themselves when full. The code signs this
 * phone in as the customer (src/sync), so orders are placed on the number they proved; then Pay.
 */
export default function Verify() {
  const { verify, loaded } = useShopState();
  const now = useClock(1_000);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const otp = useRef<OtpHandle>(null);

  if (!loaded) return <Screen back>{null}</Screen>;
  if (!verify) {
    return (
      <Screen back>
        <Empty title="No code is waiting" text="Start again with your details, and we send a new code" action="Add my details" href={routes.customer.checkout} clay="key" />
      </Screen>
    );
  }
  const left = Math.max(0, 30 - Math.floor((now - verify.sentAt) / 1000));

  const finish = async (value = code) => {
    if (busy) return;
    if (value.length < 6) {
      haptic.error();
      setError("Enter all 6 digits of the code.");
      return;
    }
    const current = getShopState().verify;
    if (!current?.otpId) {
      haptic.error();
      setError(current?.error ?? "The code is still on its way. Wait a moment, or send a new one.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const account = await confirmCode(
        current.byEmail
          ? { otpId: current.otpId, email: current.email, code: value, purpose: "customer", name: current.name }
          : { otpId: current.otpId, phone: current.phone, code: value, purpose: "customer", name: current.name, email: current.email || undefined }
      );
      haptic.success();
      update((s) => ({ verify: null, checkout: { ...s.checkout, name: s.checkout.name || account.name } }));
      router.replace(routes.customer.pay());
    } catch (failure) {
      setBusy(false);
      setError(failure instanceof Error ? failure.message : "That code didn't work. Try again.");
      otp.current?.clear();
      setCode("");
    }
  };

  return (
    <Screen
      back
      backTo="/(customer)/checkout"
      dock={
        <Button size="lg" full busy={busy} onPress={() => void finish()} haptic="none">
          Verify and continue
        </Button>
      }
    >
      <Headline size={36} style={{ marginTop: 16 }}>
        Enter the code
      </Headline>
      <Text style={{ marginTop: 12 }}>
        We sent a 6-digit code to <Text weight={700}>{verify.byEmail ? verify.email : fmtPhone(verify.phone)}</Text>
        {verify.byEmail ? ". Check the spam folder too. " : " on WhatsApp. "}
        <Act weight={600} color={color.ink} onPress={() => goBack(routes.customer.checkout)}>
          {verify.byEmail ? "Change email" : "Change number"}
        </Act>
      </Text>
      <Otp
        ref={otp}
        autoFocus
        height={60}
        fontSize={30}
        error={Boolean(error)}
        onChange={(value) => {
          setCode(value);
          if (error && value.length < 6) setError(null);
        }}
        onComplete={(value) => void finish(value)}
        style={{ marginTop: 28 }}
      />
      {error ? <ErrorText style={{ marginTop: 8 }}>{error}</ErrorText> : null}
      <Text size={15} muted style={{ marginTop: 16 }} accessibilityLiveRegion="polite">
        {left > 0 ? (
          <>
            Resend the code in{" "}
            <Num size={17} color={color.ink}>
              0:{String(left).padStart(2, "0")}
            </Num>
          </>
        ) : (
          <Act
            weight={600}
            color={color.ink}
            onPress={() => {
              sendCode(codeTarget(verify), verify.purpose, { name: verify.name, email: verify.email });
              otp.current?.clear();
              setError(null);
              toast("A new code is on its way", { tone: "ok" });
            }}
          >
            Send a new code
          </Act>
        )}
      </Text>
      {verify.error ? <ErrorText style={{ marginTop: 12 }}>{verify.error}</ErrorText> : null}
      {verify.devCode ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.infoBg }}>
          <Text size={14} color={color.info} testID="dev-code">
            Testing: your code is{" "}
            <Num size={16} color={color.info}>
              {verify.devCode}
            </Num>
            .
          </Text>
        </Panel>
      ) : SYNC_MODE === "demo" ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.infoBg }}>
          <Text size={14} color={color.info}>
            Demo: no message is sent. Any 6 digits work.
          </Text>
        </Panel>
      ) : null}
      <Panel style={{ marginTop: 16, paddingVertical: 16, paddingHorizontal: 16 }}>
        <Text size={14} lh={1.5}>
          {verify.byEmail
            ? "You only do this once on this phone. It keeps your orders safe, because only you can open them."
            : "You only do this once on this phone. It keeps your order history safe, because nobody else can order with your number."}
        </Text>
      </Panel>
    </Screen>
  );
}

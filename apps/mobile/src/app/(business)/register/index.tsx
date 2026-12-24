import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router } from "expo-router";
import { Act, Button, Field, FieldPrefix, Headline, haptic, Muted, Panel, Screen, Text, Tick, ErrorText, toast } from "@/ui";
import { codesByEmail, requestCode, SYNC_MODE, useCodeRoutes, useInvited, useMayCome, usePlatform } from "@/sync";
import { routes } from "@/routes";
import { CHECKS, cleanMobile, fmtMobile } from "@/screens/business/checks";
import { StepBar } from "@/screens/business/forms";
import { formatPhoneInput } from "@/screens/business/sign-in-flow";
import { InviteCheck } from "@/screens/invited";
import { OpenCities } from "@/screens/soon-street";
import { waitWith } from "@/screens/business/join/soon";
import { Brand, JoinLoading, SiteLink, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/**
 * B01 Register your shop: the owner's name, mobile and email, and the two ticks. Real data sends
 * a code with purpose "join" (B02 checks it and signs the owner in). Answers stay on the phone.
 */
export default function RegisterAccount() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // Until WhatsApp is set up, the code goes to the email; the team checks the number when approving.
  const codeRoutes = useCodeRoutes();
  const byEmail = codesByEmail(codeRoutes);
  const phoneRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const may = useMayCome();
  const invited = useInvited();
  const { served } = usePlatform();
  // The number or email our team invited is the one the code can go to.
  useEffect(() => {
    if (!loaded || !invited) return;
    const now = joinStore.get();
    if (invited.includes("@") ? !now.email.trim() : !now.phone.trim()) joinStore.set(invited.includes("@") ? { email: invited } : { phone: formatPhoneInput(invited) });
  }, [loaded, invited]);
  if (!loaded) return <JoinLoading />;
  if (!may) return <InviteFirst />;

  const errors = {
    owner: CHECKS.name(d.owner),
    phone: CHECKS.mobile(d.phone),
    email: CHECKS.email(d.email),
    adult: d.adult ? null : "You must be 18 or older to register a shop.",
    agree: d.agree ? null : "Tick this to agree before you continue.",
  };
  const show = (key: keyof typeof errors) => (tried ? errors[key] : null);

  const submit = async () => {
    setTried(true);
    const first = (Object.keys(errors) as (keyof typeof errors)[]).find((k) => errors[k]);
    if (first) {
      haptic.error();
      if (first === "phone") phoneRef.current?.focus();
      if (first === "email") emailRef.current?.focus();
      return;
    }
    if (busy) return;
    const now = joinStore.get();
    if (SYNC_MODE === "demo") {
      toast(`Codes sent to ${fmtMobile(now.phone)} and your email`, { tone: "ok" });
      goStep(routes.business.join.verify);
      return;
    }
    if (!codeRoutes) return;
    if (byEmail) {
      if (now.emailOk && now.emailOtp) return goStep(routes.business.join.verify);
      const email = now.email.trim().toLowerCase();
      setBusy(true);
      try {
        const sent = await requestCode(email, "join");
        joinStore.set({ emailOtp: { otpId: sent.otpId, devCode: sent.devCode }, emailOk: false, phoneOk: false, phoneOtp: null });
        toast(`Code sent to ${email}`, { tone: "ok" });
        goStep(routes.business.join.verify);
      } catch (error) {
        haptic.error();
        toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad", ms: 6000 });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (now.phoneOk && now.phoneOtp) return goStep(routes.business.join.verify);
    setBusy(true);
    try {
      const sent = await requestCode(cleanMobile(now.phone), "join");
      joinStore.set({ phoneOtp: { otpId: sent.otpId, devCode: sent.devCode }, phoneOk: false, emailOk: false, emailOtp: null });
      toast(`Code sent to ${fmtMobile(now.phone)}`, { tone: "ok" });
      goStep(routes.business.join.verify);
    } catch (error) {
      haptic.error();
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={() => void submit()} haptic="none" testID="send-code">
            Send code and continue
          </Button>
          <Button tone="ghost" full onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.business.signIn))}>
            I already have an account
          </Button>
        </>
      }
    >
      <Brand />
      <Muted size={14} weight={600} style={{ marginTop: 22 }}>
        Step 1 of 8
      </Muted>
      <StepBar n={1} style={{ marginTop: 8 }} />
      <Headline size={36} style={{ marginTop: 18 }}>
        Register your shop
      </Headline>
      <Text style={{ marginTop: 8 }}>About five minutes. You can save and finish later.</Text>
      {SYNC_MODE === "remote" && !served.everywhere && (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, gap: 4 }}>
          <OpenCities />
          <Text size={15}>
            Is your shop somewhere else?{" "}
            <Act weight={600} onPress={() => waitWith(d)}>
              Put it on the list
            </Act>
          </Text>
        </Panel>
      )}
      <View style={{ gap: 14, marginTop: 20 }}>
        <Field
          label="Owner's full name" placeholder="Venkata Ramana"
          value={d.owner}
          onChangeText={(owner) => joinStore.set({ owner })}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          next={phoneRef}
          error={show("owner")}
        />
        <Field
          ref={phoneRef}
          label="Mobile number" placeholder="98765 43210"
          value={d.phone}
          onChangeText={(text) => joinStore.set({ phone: formatPhoneInput(text), phoneOk: false })}
          pre={<FieldPrefix>+91</FieldPrefix>}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel-national"
          maxLength={11}
          next={emailRef}
          returnKeyType="next"
          hint={byEmail ? "The VyapaarMate team checks this number before your shop goes live." : "You sign in with this number. We send a code to check it."}
          error={show("phone")}
        />
        <Field
          ref={emailRef}
          label="Email" placeholder="name@example.com"
          value={d.email}
          onChangeText={(email) => joinStore.set({ email, emailOk: false })}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
          hint={byEmail ? "You sign in with this email. We send a code to check it." : "For invoices and important notices"}
          error={show("email")}
        />
      </View>
      <View style={{ gap: 12, marginTop: 18 }}>
        <View>
          <Tick on={d.adult} onChange={(adult) => joinStore.set({ adult })}>
            I am 18 or older
          </Tick>
          {show("adult") ? <ErrorText style={{ marginLeft: 32 }}>{show("adult")}</ErrorText> : null}
        </View>
        <View>
          <Tick on={d.agree} onChange={(agree) => joinStore.set({ agree })}>
            <Text size={15} lh={1.4}>
              I agree to the <SiteLink path="/terms">Terms</SiteLink>, the <SiteLink path="/seller-agreement">Seller agreement</SiteLink> and the{" "}
              <SiteLink path="/privacy">Privacy notice</SiteLink>
            </Text>
          </Tick>
          {show("agree") ? <ErrorText style={{ marginLeft: 32 }}>{show("agree")}</ErrorText> : null}
        </View>
      </View>
    </Screen>
  );
}

/** Before launch, in place of the first step: only a shop our team invited may start. */
function InviteFirst() {
  return (
    <Screen pad={[48, 16, 0]} back={router.canGoBack()}>
      <Brand />
      <Headline size={36} style={{ marginTop: 24 }}>
        Register your shop
      </Headline>
      <Text style={{ marginTop: 8, marginBottom: 24 }}>VyapaarMate isn&apos;t open yet. If our team invited your shop, start with the mobile number or email you gave them.</Text>
      <InviteCheck />
    </Screen>
  );
}

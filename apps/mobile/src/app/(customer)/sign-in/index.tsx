import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Act, Button, Clay, Field, FieldPrefix, Headline, haptic, Panel, Rule, Screen, Text } from "@/ui";
import { askInvited, codesByEmail, SYNC_MODE, useAccount, useClosed, useCodeRoutes, usePlatform } from "@/sync";
import { routes } from "@/routes";
import { emailError, formatPhoneInput, phoneError } from "@/screens/customer/account-data";
import { checkoutAfterSignIn, sendCustomerCode } from "@/screens/customer/sign-in-flow";
import { NotInvited, openPreRegister } from "@/screens/invited";

/**
 * C18 Sign in with a code: the phone the customer orders with, a 6-digit code next (the code
 * screen). With ?add=phone (after an email sign-in) it adds a phone to the account instead.
 */
export default function SignIn() {
  const { add } = useLocalSearchParams<{ add?: string }>();
  const adding = add === "phone";
  const { account } = useAccount();
  // Until WhatsApp is set up, codes go to an email address instead of the phone.
  const codeRoutes = useCodeRoutes();
  // Someone who joined with an email gets the code there, also once phone codes are on.
  const [viaEmail, setViaEmail] = useState(false);
  const canSwitch = !adding && !!codeRoutes?.phone && codeRoutes.email;
  const byEmail = codesByEmail(codeRoutes) || (canSwitch && viaEmail);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  // Before launch only people the team invited get a code; everyone else is told so here.
  const closed = useClosed();
  const { paused } = usePlatform();
  const [refused, setRefused] = useState(false);
  const problem = byEmail ? emailError(email) : phoneError(phone);
  const back = router.canGoBack();

  const send = async () => {
    if (!codeRoutes) return;
    setTried(true);
    setFailure("");
    setRefused(false);
    if (problem) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      if (closed && !adding && !(await askInvited(byEmail ? email : phone))) {
        haptic.warning();
        setRefused(true);
        return;
      }
      await sendCustomerCode(byEmail ? email : phone, adding ? "add" : "signin");
      router.push(routes.customer.signInCode);
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back={back}
      backTo="/(customer)/(tabs)/account"
      dock={
        <Text size={13} muted center>
          By continuing you agree to the{" "}
          <Act weight={400} onPress={() => router.push(routes.customer.legalDoc("terms"))}>
            Terms
          </Act>{" "}
          and the{" "}
          <Act weight={400} onPress={() => router.push(routes.customer.legalDoc("privacy"))}>
            Privacy notice
          </Act>
        </Text>
      }
    >
      <Clay name="waving_hand" size={80} style={{ marginTop: back ? 0 : 4 }} />
      <Headline size={40} style={{ marginTop: 16 }}>
        {adding ? "Add your phone" : "Sign in"}
      </Headline>
      <Text style={{ marginTop: 12 }}>
        {adding && byEmail
          ? "Adding a phone number opens later. For now you sign in with a code sent to your email"
          : adding
            ? "Add the number you order with once. Next time you sign in with a code instead of a password."
            : byEmail
              ? "Use your email. We send a 6-digit code to it."
              : "Use the phone number you order with. We send a 6-digit code on WhatsApp."}
      </Text>
      {!account && !adding && checkoutAfterSignIn() ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text size={14}>Sign in or create an account to place your order. Your cart is kept, and you come straight back to it.</Text>
        </Panel>
      ) : null}
      {account && !adding ? (
        <Panel style={{ marginTop: 16, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text size={14} accessibilityRole="text">
            You&apos;re signed in{account.name ? ` as ${account.name}` : ""}.{" "}
            <Act onPress={() => router.navigate(routes.customer.account)}>Go to your account</Act>
          </Text>
        </Panel>
      ) : null}
      {adding && byEmail ? (
        <Button size="lg" full onPress={() => router.navigate(routes.customer.account)} style={{ marginTop: 24 }}>
          Go to your account
        </Button>
      ) : byEmail ? (
        <Field
          label="Email"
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
          error={failure || (tried ? (problem ?? "") : "")}
          style={{ marginTop: 24 }}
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
          style={{ marginTop: 24 }}
          testID="phone"
        />
      )}
      {canSwitch ? (
        <Text size={15} style={{ marginTop: 12 }}>
          <Act
            weight={600}
            onPress={() => {
              setViaEmail(!viaEmail);
              setTried(false);
              setFailure("");
            }}
          >
            {viaEmail ? "Use my mobile number instead" : "Joined with your email? Get the code there"}
          </Act>
        </Text>
      ) : null}
      {refused && <NotInvited />}
      {adding && byEmail ? null : (
        <Button size="lg" full busy={busy} onPress={send} style={{ marginTop: 16 }} testID="send-code">
          Send code
        </Button>
      )}
      {SYNC_MODE === "demo" && (
        <Text size={13} muted style={{ marginTop: 8 }}>
          Demo: any mobile number and any 6 digits work
        </Text>
      )}
      {!adding && (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 }}>
            <Rule style={{ flex: 1 }} />
            <Text size={14} muted>
              or
            </Text>
            <Rule style={{ flex: 1 }} />
          </View>
          <Button tone="out" size="lg" full icon="mail" onPress={() => router.push(routes.customer.signInEmail)} style={{ marginTop: 16 }}>
            Sign in with email and password
          </Button>
          {closed ? (
            !refused && (
              <Text center style={{ marginTop: 24 }}>
                Not invited yet?{" "}
                <Act weight={700} onPress={openPreRegister}>
                  Pre-register
                </Act>
              </Text>
            )
          ) : (
            !paused.signups && (
              <Text center style={{ marginTop: 24 }}>
                New here?{" "}
                <Act weight={700} onPress={() => router.push(routes.customer.signUp)}>
                  Create an account
                </Act>
              </Text>
            )
          )}
        </>
      )}
    </Screen>
  );
}

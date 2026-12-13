import { useRef, useState } from "react";
import type { TextInput } from "react-native";
import { router } from "expo-router";
import { Act, Button, Clay, ErrorText, Field, FieldPrefix, Headline, haptic, Screen, Text, Tick } from "@/ui";
import { routes } from "@/routes";
import { codesByEmail, useCodeRoutes } from "@/sync";
import { emailError, emailPattern, formatPhoneInput, phoneError } from "@/screens/customer/account-data";
import { sendCustomerCode } from "@/screens/customer/sign-in-flow";

/** C19 Create your account: name, phone, optional email, 18 or older; a code next. */
export default function SignUp() {
  // Until WhatsApp is set up the code goes to the email, which is then required; no phone is asked.
  const codeRoutes = useCodeRoutes();
  const byEmail = codesByEmail(codeRoutes);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [adult, setAdult] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const errors = {
    name: name.trim().length < 2 ? "Add your name" : "",
    phone: byEmail ? "" : (phoneError(phone) ?? ""),
    email: byEmail ? (emailError(email) ?? "") : email.trim() && !emailPattern.test(email.trim()) ? "That doesn't look like an email address" : "",
    adult: adult ? "" : "You need to be 18 or older to make an account",
  };

  const submit = async () => {
    if (!codeRoutes) return;
    setTried(true);
    setFailure("");
    const first = (["name", "phone", "email", "adult"] as const).find((k) => errors[k]);
    if (first) {
      haptic.error();
      if (first !== "adult") ({ name: nameRef, phone: phoneRef, email: emailRef })[first].current?.focus();
      return;
    }
    setBusy(true);
    try {
      if (byEmail) await sendCustomerCode(email, "signup", { name: name.trim() });
      else await sendCustomerCode(phone, "signup", { name: name.trim(), email: email.trim().toLowerCase() });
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
      back
      backTo="/(customer)/sign-in"
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={submit}>
            Send code
          </Button>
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
        </>
      }
    >
      <Clay name="smiling_face_with_smiling_eyes" size={64} style={{ marginTop: 4 }} />
      <Headline size={34} style={{ marginTop: 12 }}>
        Create your account
      </Headline>
      <Text style={{ marginTop: 12 }}>It keeps your orders, bookings and receipts in one place</Text>
      <Field ref={nameRef} label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" next={byEmail ? emailRef : phoneRef} error={tried ? errors.name : ""} style={{ marginTop: 20 }} />
      {byEmail ? null : (
        <Field
          ref={phoneRef}
          label="Mobile number"
          value={phone}
          onChangeText={(text) => setPhone(formatPhoneInput(text))}
          pre={<FieldPrefix>+91</FieldPrefix>}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel-national"
          maxLength={11}
          next={emailRef}
          returnKeyType="next"
          error={tried ? errors.phone : ""}
          style={{ marginTop: 16 }}
        />
      )}
      <Field
        ref={emailRef}
        label={byEmail ? "Email" : "Email (optional)"}
        value={email}
        onChangeText={setEmail}
        placeholder="For receipts by email"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={submit}
        error={tried ? errors.email : ""}
        hint={byEmail ? "We send a 6-digit code here to check it is yours" : "We never send ads to this address"}
        style={{ marginTop: 16 }}
      />
      <Tick on={adult} onChange={setAdult} style={{ marginTop: 20 }}>
        <Text>I am 18 or older</Text>
      </Tick>
      {tried && errors.adult ? <ErrorText style={{ marginTop: 8 }}>{errors.adult}</ErrorText> : null}
      {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
    </Screen>
  );
}

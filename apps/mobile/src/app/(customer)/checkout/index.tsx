import { useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Redirect, router } from "expo-router";
import { cleanPhone, isService } from "@shared/sync/model";
import { Act, Button, ErrorText, Field, FieldPrefix, haptic, Screen, Text, Tick, toast } from "@/ui";
import { codesByEmail, useAccount, useCodeRoutes, useUpdateRequired } from "@/sync";
import { routes } from "@/routes";
import { formatPhoneInput } from "@/screens/customer/account-data";
import { sendCode } from "@/screens/customer/actions";
import { markCheckoutAfterSignIn, takeCheckoutAfterSignIn } from "@/screens/customer/sign-in-flow";
import { cartType, checkDetails, type DetailErrors as Errors } from "@/screens/customer/data";
import { useTarget } from "@/screens/customer/hooks";
import { Empty, Loading, TitleBar } from "@/screens/customer/kit";
import { getShopState, setCheckout } from "@/screens/customer/store";

/**
 * C06 Your details: name, mobile number (a code checks it, C07, unless this phone is already
 * signed in with it), delivery address, a note, WhatsApp consent and the age check.
 */
export default function Details() {
  const { loaded, account } = useAccount();
  // Phone codes off (no WhatsApp yet): the code goes to an email, and the number is for the shop to call.
  const codeRoutes = useCodeRoutes();
  const emailCodes = codesByEmail(codeRoutes);
  const needEmail = emailCodes && !account;
  const { ready, shop, q, cart, checkout } = useTarget();
  const updateRequired = useUpdateRequired();
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);
  const filled = useRef(false);

  // Back here signed in: the cart need not open checkout again.
  useEffect(() => {
    if (account) takeCheckoutAfterSignIn();
  }, [account]);

  // Fill in what the phone already knows: the signed-in name and number.
  useEffect(() => {
    if (!ready || filled.current) return;
    filled.current = true;
    const c = getShopState().checkout;
    if (!c.name && account?.name) setCheckout({ name: account.name });
    if (!c.phone && account?.phone) setCheckout({ phone: account.phone });
    if (account && !c.adult) setCheckout({ adult: true });
  }, [ready, account]);

  if (updateRequired) return <Redirect href={routes.customer.update} />;
  if (!ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (!shop || !q || !q.count)
    return (
      <Screen back>
        <Empty title="Nothing to check out" text="Your cart is empty. Add something from a shop first." />
      </Screen>
    );
  // Orders belong to an account: sign in or create one, and this screen is here when you come back.
  if (loaded && !account)
    return (
      <Screen back>
        <Empty
          title="Sign in to place your order"
          text="Your cart is kept. Sign in or create an account, and you come straight back here"
          action="Sign in or create an account"
          clay="waving_hand"
          onPress={() => {
            markCheckoutAfterSignIn();
            router.push(routes.customer.signIn);
          }}
        />
      </Screen>
    );

  const service = isService(shop.kind);
  const delivery = cartType(shop, cart.type) === "DELIVERY";
  const errors = checkDetails(checkout, delivery, needEmail);
  const show = (k: keyof Errors) => ((tried || touched[k]) && errors[k]) || null;
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = () => {
    if (!codeRoutes) return;
    setTried(true);
    const first = (["name", "phone", "email", "address", "adult"] as const).find((k) => errors[k]);
    if (first) {
      haptic.error();
      ({ name: nameRef, phone: phoneRef, email: emailRef, address: addressRef, adult: null })[first]?.current?.focus();
      return;
    }
    const phone = cleanPhone(checkout.phone);
    setCheckout({ phone, name: checkout.name.trim() });
    if (emailCodes && account) {
      router.push(routes.customer.pay());
      return;
    }
    if (needEmail) {
      const email = (checkout.email ?? "").trim().toLowerCase();
      setCheckout({ email });
      sendCode(email, "checkout", { name: checkout.name.trim() });
      router.push(routes.customer.verify);
      return;
    }
    if (account?.phone === phone) {
      toast("This number is already checked on this phone", { tone: "ok" });
      router.push(routes.customer.pay());
      return;
    }
    sendCode(phone, "checkout", { name: checkout.name.trim() });
    router.push(routes.customer.verify);
  };

  return (
    <Screen
      dock={
        <Button size="lg" full onPress={submit} haptic="none">
          {emailCodes && account ? "Continue to payment" : "Send code"}
        </Button>
      }
    >
      <TitleBar title="Your details" back={routes.customer.cart()} />
      <Text size={14} muted style={{ marginTop: 4 }}>
        So {shop.name} knows whose {service ? "booking" : "order"} it is
      </Text>
      <View style={{ gap: 16, marginTop: 20 }}>
        <Field
          ref={nameRef}
          label="Your name"
          value={checkout.name}
          onChangeText={(name) => setCheckout({ name })}
          onBlur={blur("name")}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          next={phoneRef}
          error={show("name")}
        />
        <Field
          ref={phoneRef}
          label="Mobile number"
          value={checkout.phone}
          onChangeText={(value) => setCheckout({ phone: formatPhoneInput(value) })}
          onBlur={blur("phone")}
          keyboardType="phone-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          placeholder="98765 43210"
          pre={<FieldPrefix>+91</FieldPrefix>}
          next={needEmail ? emailRef : delivery ? addressRef : noteRef}
          returnKeyType="next"
          error={show("phone")}
          hint={emailCodes ? `${shop.name} calls this number if they need to` : "We send a one-time code to check it is yours"}
        />
        {needEmail && (
          <Field
            ref={emailRef}
            label="Email"
            value={checkout.email ?? ""}
            onChangeText={(email) => setCheckout({ email })}
            onBlur={blur("email")}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="name@gmail.com"
            next={delivery ? addressRef : noteRef}
            returnKeyType="next"
            error={show("email")}
            hint="We send a one-time code here to check it is yours"
          />
        )}
        {delivery && (
          <Field
            ref={addressRef}
            label="Delivery address"
            value={checkout.address}
            onChangeText={(address) => setCheckout({ address })}
            onBlur={blur("address")}
            autoComplete="street-address"
            textContentType="fullStreetAddress"
            placeholder="House, street, area"
            next={noteRef}
            error={show("address")}
          />
        )}
        <Field
          ref={noteRef}
          label="Note for the shop (optional)"
          value={checkout.note}
          maxLength={160}
          onChangeText={(note) => setCheckout({ note })}
          placeholder="For example, less oil"
          returnKeyType="send"
          onSubmitEditing={submit}
        />
      </View>
      <View style={{ gap: 16, marginTop: 24 }}>
        <Tick on={checkout.updates} onChange={(on) => setCheckout({ updates: on })}>
          <Text size={15} lh={1.4}>
            Send me {service ? "booking" : "order"} updates on WhatsApp from <Text weight={700}>{shop.name}</Text>, such as when my {service ? "booking is confirmed" : "order is ready"}.
          </Text>
        </Tick>
        <Tick on={checkout.offers} onChange={(on) => setCheckout({ offers: on })}>
          <Text size={15} lh={1.4}>
            Also send me offers from {shop.name} on WhatsApp. I can stop them anytime.
          </Text>
        </Tick>
        <View>
          <Tick
            on={checkout.adult}
            onChange={(on) => {
              setCheckout({ adult: on });
              setTouched((t) => ({ ...t, adult: true }));
            }}
          >
            I am 18 or older.
          </Tick>
          {show("adult") ? <ErrorText style={{ marginTop: 8 }}>{show("adult")}</ErrorText> : null}
        </View>
      </View>
      <Text size={14} muted style={{ marginTop: 16 }}>
        Read{" "}
        <Act weight={600} color="#000" onPress={() => router.push(routes.customer.legal)}>
          how your number is used
        </Act>{" "}
        (English, తెలుగు, ಕನ್ನಡ, हिन्दी). {shop.name} decides how its customer list is used; VyapaarMate only stores it for them.
      </Text>
    </Screen>
  );
}

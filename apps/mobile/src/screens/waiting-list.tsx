import { useState } from "react";
import { Pressable, View } from "react-native";
import { PRE_FIELDS, PRE_SHOP_KINDS, preProblem, type PreField, type PreKind, type PreRegistration } from "@shared/launch";
import { api, API_URL } from "@/sync";
import { Act, Button, Chip, ErrorText, Field, FieldPrefix, Headline, haptic, Icon, Muted, Screen, Text, Tick } from "@/ui";
import * as WebBrowser from "expo-web-browser";
import { formatPhoneInput } from "@/screens/customer/account-data";

/**
 * Leaving a number where VyapaarMate isn't open yet: the website's pre-registration form
 * (screens/site/parts/pre-register.tsx) in the app, with everything they already told us filled in.
 * What is known is carried in memory, never in a link.
 */
const EMPTY = { name: "", phone: "", email: "", shopName: "", shopKind: "", town: "", pin: "" };
type Values = typeof EMPTY;
let known: Partial<Values> = {};
export const keepForWaitingList = (values: Partial<Values>) => {
  known = values;
};

const page = (path: string) => void WebBrowser.openBrowserAsync(`${API_URL}${path}`).catch(() => undefined);

export function WaitingList({ kind, from, onDone }: { kind: PreKind; from: "area" | "join"; onDone: () => void }) {
  const [values, setValues] = useState<Values>(() => ({ ...EMPTY, ...known, phone: formatPhoneInput(known.phone ?? "") }));
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const form: PreRegistration = { ...values, kind };
  const set = (field: PreField) => (value: string) => setValues((now) => ({ ...now, [field]: value }));
  const error = (field: PreField) => (tried ? preProblem(field, form) : null);

  const send = async () => {
    setTried(true);
    setFailure("");
    if (busy) return;
    if (!agree || PRE_FIELDS.some((field) => preProblem(field, form))) return haptic.error();
    setBusy(true);
    try {
      const { ref } = await api<{ ref: string }>("/api/v2/intake/pre-register", { ...form, agree: true, from });
      haptic.success();
      setSaved(ref);
    } catch (problem) {
      haptic.error();
      setFailure((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (saved)
    return (
      <Screen pad={[52, 16, 0]} dock={<Button size="lg" full onPress={onDone}>Done</Button>}>
        <Icon name="check" size={36} />
        <Headline size={32} style={{ marginTop: 16 }}>
          {kind === "shop" ? "Your shop is on the list" : "You are on the list"}
        </Headline>
        <Text size={17} style={{ marginTop: 12 }}>
          We message +91 {values.phone} when VyapaarMate opens in {values.town.trim()}.
        </Text>
        <Muted size={15} style={{ marginTop: 12 }}>
          Reference {saved}. Something wrong? Send the form again with the same number and we correct it.
        </Muted>
      </Screen>
    );

  return (
    <Screen
      back
      dock={
        <>
          {failure ? <ErrorText>{failure}</ErrorText> : null}
          <Button size="lg" full busy={busy} haptic="none" onPress={() => void send()} testID="join-list">
            {kind === "shop" ? "Put my shop on the list" : "Tell me when you open here"}
          </Button>
        </>
      }
    >
      <Headline size={32}>Coming to your area</Headline>
      <Text style={{ marginTop: 8 }}>Leave your number and we message you when we open where you are.</Text>
      <View style={{ gap: 16, marginTop: 24 }}>
        {kind === "shop" && (
          <>
            <Field label="Business name" value={values.shopName} onChangeText={set("shopName")} autoCapitalize="words" maxLength={80} error={error("shopName")} />
            <View style={{ gap: 8 }}>
              <Text size={15} weight={600} lh={1.4}>
                Kind of business
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Kind of business" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {PRE_SHOP_KINDS.map((name) => {
                  const on = values.shopKind === name;
                  return (
                    <Pressable
                      key={name}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      hitSlop={4}
                      onPress={() => {
                        haptic.select();
                        set("shopKind")(name);
                      }}
                    >
                      <Chip tone={on ? "ink" : "plain"} height={36} size={14} style={{ paddingHorizontal: 12 }}>
                        {name}
                      </Chip>
                    </Pressable>
                  );
                })}
              </View>
              {error("shopKind") ? <ErrorText>{error("shopKind")}</ErrorText> : null}
            </View>
          </>
        )}
        <Field label="Your name" value={values.name} onChangeText={set("name")} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={80} error={error("name")} testID="list-name" />
        <Field
          label="Mobile number"
          value={values.phone}
          onChangeText={(text) => set("phone")(formatPhoneInput(text))}
          pre={<FieldPrefix>+91</FieldPrefix>}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel-national"
          maxLength={11}
          error={error("phone")}
          testID="list-phone"
        />
        <Field label="Area and town" value={values.town} onChangeText={set("town")} placeholder="Benz Circle, Vijayawada" maxLength={80} error={error("town")} testID="list-town" />
        <Field label="PIN code" value={values.pin} onChangeText={(text) => set("pin")(text.replace(/\D/g, "").slice(0, 6))} placeholder="520010" keyboardType="number-pad" autoComplete="postal-code" textContentType="postalCode" maxLength={6} style={{ maxWidth: 200 }} error={error("pin")} testID="list-pin" />
        <Field label="Email, if you have one" value={values.email} onChangeText={set("email")} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" autoCapitalize="none" autoCorrect={false} maxLength={120} error={error("email")} />
        <View>
          <Tick on={agree} onChange={setAgree}>
            <Text size={15} lh={1.45}>
              I am 18 or older. VyapaarMate may call or message me about its opening, by SMS, WhatsApp or email. I have read the <Act weight={600} onPress={() => page("/terms")}>Terms</Act> and the <Act weight={600} onPress={() => page("/privacy")}>Privacy notice</Act>.
            </Text>
          </Tick>
          {tried && !agree ? <ErrorText style={{ marginLeft: 32, marginTop: 4 }}>Tick the box so we may contact you</ErrorText> : null}
        </View>
      </View>
      <Muted size={14} style={{ marginTop: 16 }}>
        Free. It is not an account or a contract.
      </Muted>
    </Screen>
  );
}

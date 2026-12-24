import { useState } from "react";
import { Linking, View } from "react-native";
import { guestKey, NOT_INVITED } from "@shared/launch";
import { API_URL, askInvited, VARIANT } from "@/sync";
import { Act, Button, Field, haptic, Panel, Text, toast } from "@/ui";

/** The website's pre-registration form, in the phone's browser. */
export const openPreRegister = () => void Linking.openURL(`${API_URL}/pre-register?for=${VARIANT === "business" ? "shop" : "customer"}&from=app`).catch(() => toast("Open vyapaarmate.com/pre-register in your browser", { tone: "info" }));

/** Said wherever someone who isn't on the team's list tries to come in before launch. */
export function NotInvited() {
  return (
    <Panel style={{ marginTop: 16, paddingVertical: 16, paddingHorizontal: 16, gap: 12, alignItems: "flex-start" }}>
      <Text size={15} lh={1.5} accessibilityRole="alert">
        {NOT_INVITED}
      </Text>
      <Button size="sm" tone="out" onPress={openPreRegister}>
        Pre-register
      </Button>
    </Panel>
  );
}

/** Asks for the number or email someone gave the team; what comes next opens once the server finds it on the list. */
export function InviteCheck() {
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState(false);
  const check = async () => {
    if (busy) return;
    setRefused(false);
    if (!guestKey(who)) {
      haptic.error();
      setError("Enter a 10-digit mobile number or an email like name@example.com");
      return;
    }
    setError("");
    setBusy(true);
    try {
      if (await askInvited(who)) haptic.success();
      else {
        haptic.warning();
        setRefused(true);
      }
    } catch (problem) {
      haptic.error();
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <Field
        label="Mobile number or email"
        value={who}
        onChangeText={(text) => {
          setWho(text);
          setError("");
          setRefused(false);
        }}
        placeholder="98765 43210"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        maxLength={120}
        returnKeyType="go"
        onSubmitEditing={() => void check()}
        hint="The one you gave the VyapaarMate team"
        error={error}
        testID="invited-who"
      />
      {refused && <NotInvited />}
      <Button size="lg" full busy={busy} haptic="none" onPress={() => void check()} style={{ marginTop: 16 }} testID="invited-continue">
        Continue
      </Button>
      {!refused && (
        <Text style={{ marginTop: 24 }}>
          Not invited yet?{" "}
          <Act weight={600} onPress={openPreRegister}>
            Pre-register
          </Act>
        </Text>
      )}
    </View>
  );
}

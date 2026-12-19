import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Card, Chip, Field, haptic, Muted, Screen, Text } from "@/ui";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { DockButton, Note, TitleHead } from "@/screens/business/forms";
import { legalNameOf } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/** B04, clinic version: GST is exempt and locked; the clinic registration number replaces FSSAI. */
export default function RegisterLegalClinic() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const legalRef = useRef<TextInput>(null);
  const panRef = useRef<TextInput>(null);
  const regRef = useRef<TextInput>(null);
  if (!loaded) return <JoinLoading />;

  const errors = { legal: CHECKS.name(legalNameOf(d)), pan: CHECKS.pan(d.pan), reg: CHECKS.clinicReg(d.clinicReg) };
  const show = (key: keyof typeof errors) => (tried ? errors[key] : null);
  const refs = { legal: legalRef, pan: panRef, reg: regRef };
  const submit = () => {
    setTried(true);
    const first = (Object.keys(errors) as (keyof typeof errors)[]).find((k) => errors[k]);
    if (first) {
      haptic.error();
      refs[first].current?.focus();
      return;
    }
    goStep(routes.business.join.bank);
  };

  return (
    <Screen pad={[48, 16, 0]} dock={<DockButton onPress={submit}>Continue</DockButton>}>
      <TitleHead title="Legal and tax" back={routes.business.join.shop} step={4} suffix={d.shopName.trim() || "your clinic"} />
      <View style={{ gap: 16, marginTop: 16 }}>
        <Field ref={legalRef} label="Legal name, as on PAN" placeholder="Care Clinic (Proprietor: Dr. Anitha Rao)" value={legalNameOf(d)} onChangeText={(legalName) => joinStore.set({ legalName })} autoComplete="organization" next={panRef} error={show("legal")} />
        <Field
          ref={panRef}
          label="PAN" placeholder="ABCDE1234F"
          value={d.pan}
          onChangeText={(text) => joinStore.set({ pan: text.toUpperCase().replace(/\s/g, "") })}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={10}
          next={regRef}
          error={show("pan")}
        />
        <Field
          ref={regRef}
          label="Clinic registration number"
          value={d.clinicReg}
          onChangeText={(clinicReg) => joinStore.set({ clinicReg })}
          placeholder="As on your certificate"
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={submit}
          hint="Needed in states with a clinic registration law, such as Andhra Pradesh. Leave blank if your state has none."
          error={show("reg")}
        />
      </View>
      <Card style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text weight={600}>GST</Text>
          <Chip tone="ok">Exempt, healthcare</Chip>
        </View>
        <Muted size={14} style={{ marginTop: 4 }}>
          Consultation receipts show &quot;healthcare service, exempt from GST&quot;. Locked for clinics.
        </Muted>
      </Card>
      <Note style={{ marginTop: 12 }}>Each doctor&apos;s medical council registration is added in Doctors next. Their names and numbers appear on bookings and receipts.</Note>
    </Screen>
  );
}

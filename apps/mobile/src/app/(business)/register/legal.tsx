import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Chip, ErrorText, Field, Headline, haptic, Muted, Screen, Text } from "@/ui";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { DockButton, InlineHead, RadioRows } from "@/screens/business/forms";
import { fssaiApplies, isFoodKind, legalNameOf } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

const panOfGstin = (g: string) => g.trim().toUpperCase().slice(2, 12);

/** B04 Legal and tax: legal name, PAN, GST and, where it applies, FSSAI (required for food shops; salons and others never see it). */
export default function RegisterLegal() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const panRef = useRef<TextInput>(null);
  const gstinRef = useRef<TextInput>(null);
  const fssaiRef = useRef<TextInput>(null);
  const toRef = useRef<TextInput>(null);
  const legalRef = useRef<TextInput>(null);
  if (!loaded) return <JoinLoading />;

  const food = isFoodKind(d.kind);
  const asksFssai = fssaiApplies(d.kind);
  const pan = d.pan.trim().toUpperCase();
  const gstinProblem =
    d.gst === "none" ? null : CHECKS.gstin(d.gstin) ?? (pan && !CHECKS.pan(pan) && panOfGstin(d.gstin) !== pan ? `This GSTIN belongs to PAN ${panOfGstin(d.gstin)}, not ${pan}. Check both.` : null);
  const errors = {
    legal: CHECKS.name(legalNameOf(d)),
    pan: CHECKS.pan(d.pan),
    gstin: gstinProblem,
    fssai: !asksFssai ? null : food ? CHECKS.fssai(d.fssai) : CHECKS.fssaiOptional(d.fssai),
    fssaiTo: asksFssai && d.fssai.replace(/\D/g, "") ? CHECKS.validTo(d.fssaiTo) : null,
  };
  const show = (key: keyof typeof errors) => (tried ? errors[key] : null);
  const refs = { legal: legalRef, pan: panRef, gstin: gstinRef, fssai: fssaiRef, fssaiTo: toRef };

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
    <Screen dock={<DockButton onPress={submit}>Continue</DockButton>}>
      <InlineHead back={routes.business.join.shop} step={4} />
      <Headline size={32} style={{ marginTop: 16 }}>
        Legal and tax
      </Headline>
      <Text size={15} style={{ marginTop: 4 }}>
        Customers see these on your page and receipts, as Indian e-commerce rules require
      </Text>
      <View style={{ gap: 12, marginTop: 16 }}>
        <Field
          ref={legalRef}
          label="Legal name" placeholder="Sri Sai Tiffins (Proprietor: Venkata Ramana)"
          value={legalNameOf(d)}
          onChangeText={(legalName) => joinStore.set({ legalName })}
          autoComplete="organization"
          next={panRef}
          error={show("legal")}
        />
        <Field
          ref={panRef}
          label="PAN" placeholder="ABCDE1234F"
          value={d.pan}
          onChangeText={(text) => joinStore.set({ pan: text.toUpperCase().replace(/\s/g, "") })}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={10}
          next={d.gst !== "none" ? gstinRef : asksFssai ? fssaiRef : undefined}
          hint="We never ask for Aadhaar"
          error={show("pan")}
        />
        <View style={{ gap: 8 }}>
          <Text size={15} weight={600} lh={1.4}>
            GST
          </Text>
          <RadioRows
            label="GST"
            value={d.gst}
            onPick={(gst) => joinStore.set({ gst })}
            options={[
              { value: "none", label: "Not registered for GST" },
              { value: "composition", label: "Composition scheme" },
              { value: "regular", label: "Registered, regular GST" },
            ]}
          />
        </View>
        {d.gst !== "none" && (
          <Field
            ref={gstinRef}
            label="GSTIN" placeholder="37ABCDE1234F1ZZ"
            value={d.gstin}
            onChangeText={(text) => joinStore.set({ gstin: text.toUpperCase().replace(/\s/g, "") })}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={15}
            next={asksFssai ? fssaiRef : undefined}
            post={!gstinProblem ? <Chip tone="ok">Checked</Chip> : undefined}
            error={show("gstin")}
          />
        )}
        {asksFssai ? (
          <View style={{ gap: 8 }}>
            <Text size={15} weight={600} lh={1.4}>
              {food ? "FSSAI licence or registration" : "FSSAI registration, if you sell food items"}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
              <Field
                ref={fssaiRef}
                accessibilityLabel="FSSAI number"
                value={d.fssai}
                onChangeText={(text) => joinStore.set({ fssai: text.replace(/\D/g, "").slice(0, 14) })}
                keyboardType="number-pad"
                maxLength={14}
                next={toRef}
                returnKeyType="next"
                invalid={Boolean(show("fssai"))}
                style={{ flex: 1 }}
              />
              <Field
                ref={toRef}
                accessibilityLabel="Valid to (month/year)"
                value={d.fssaiTo}
                onChangeText={(fssaiTo) => joinStore.set({ fssaiTo })}
                placeholder="03/2028"
                keyboardType="numbers-and-punctuation"
                returnKeyType="next"
                onSubmitEditing={submit}
                invalid={Boolean(show("fssaiTo"))}
                style={{ flex: 1 }}
              />
            </View>
            {show("fssai") || show("fssaiTo") ? (
              <ErrorText>{show("fssai") ?? show("fssaiTo")}</ErrorText>
            ) : (
              <Muted size={14}>{food ? "Required before your shop goes live, we remind you before it expires" : "Shops selling packaged food need it, leave it blank if you don't"}</Muted>
            )}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

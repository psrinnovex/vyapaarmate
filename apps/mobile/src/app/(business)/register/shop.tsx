import { useRef, useState } from "react";
import { openIn } from "@shared/cities";
import { SYNC_MODE, usePlatform } from "@/sync";
import { Pressable, View, type TextInput } from "react-native";
import { Chip, Field, FieldPrefix, haptic, HoursPicker, hoursProblem, Icon, Muted, Screen, ShopBoard, Text, toast } from "@/ui";
import { PinCard } from "@/screens/business/pin";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { DockButton, TitleHead } from "@/screens/business/forms";
import { asksShopPhone, KINDS } from "@/screens/business/join/logic";
import { formatPhoneInput } from "@/screens/business/sign-in-flow";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { ShopSoon } from "@/screens/business/join/soon";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";
import { transliterate, type SignScript } from "@shared/i18n/translit";
import { addressOf } from "@shared/map-bridge";
import { rangesOf } from "@shared/hours";

const SIGN_SCRIPTS: { id: SignScript; label: string }[] = [
  { id: "te", label: "Telugu" },
  { id: "kn", label: "Kannada" },
  { id: "hi", label: "Hindi" },
];

/**
 * B03 Your shop: names, kind, address, pincode and hours, with the signboard drawn as it is typed.
 * Another business for a signed-in owner starts here, and also asks for the shop's mobile.
 */
export default function RegisterShop() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [tried, setTried] = useState(false);
  const localRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const pinRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  // What the hours picker says is missing (its half-chosen times aren't kept in the answers).
  const [hoursIssue, setHoursIssue] = useState<string | null | undefined>(undefined);
  const { served } = usePlatform();
  const [soon, setSoon] = useState(false);
  if (!loaded) return <JoinLoading />;
  const script: SignScript = d.signScript ?? (/[\u0C80-\u0CFF]/.test(d.shopLocal) ? "kn" : /[\u0900-\u097F]/.test(d.shopLocal) ? "hi" : "te");
  const askPhone = asksShopPhone(d);

  const errors = {
    shopName: d.shopName.trim().length < 2 ? "Add your shop's name." : null,
    address: CHECKS.address(d.address),
    pincode: CHECKS.pincode(d.pincode),
    phone: askPhone ? CHECKS.mobile(d.phone) : null,
    hours: hoursIssue !== undefined ? hoursIssue : hoursProblem(rangesOf(d.hours)),
  };
  const show = (key: keyof typeof errors) => (tried ? errors[key] : null);
  const refs = { shopName: null, address: addressRef, pincode: pinRef, phone: phoneRef, hours: null };

  const submit = () => {
    setTried(true);
    const first = (Object.keys(errors) as (keyof typeof errors)[]).find((k) => errors[k]);
    if (first) {
      haptic.error();
      refs[first]?.current?.focus();
      return;
    }
    if (!d.geo) {
      haptic.error();
      toast("Set your shop's pin, so customers nearby can find you", { tone: "bad", ms: 4500 });
      return;
    }
    // Shops join where VyapaarMate is open; elsewhere this one goes on the waiting list (features/cities.ts).
    if (SYNC_MODE === "remote" && !openIn(served, d.geo)) return setSoon(true);
    goStep(d.kind === "clinic" ? routes.business.join.legalClinic : routes.business.join.legal);
  };

  if (soon) return <ShopSoon d={d} onBack={() => setSoon(false)} />;
  return (
    <Screen pad={[48, 16, 0]} dock={<DockButton onPress={submit}>Continue</DockButton>}>
      <TitleHead title="Your shop" back={d.another ? routes.business.chooseShop : routes.business.join.verify} step={3} />
      <View style={{ gap: 8, marginTop: 16 }}>
        <Field
          label="Shop name in English" placeholder="Sri Sai Tiffins"
          value={d.shopName}
          onChangeText={(shopName) => joinStore.set({ shopName, ...(d.localByHand ? {} : { shopLocal: transliterate(shopName, script) }) })}
          autoComplete="organization"
          textContentType="organizationName"
          autoCapitalize="words"
          next={localRef}
          error={show("shopName")}
        />
        <View style={{ gap: 8 }}>
          <Text size={15} weight={600} lh={1.4}>
            Signboard language
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Signboard language" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {SIGN_SCRIPTS.map((x) => {
              const on = x.id === script;
              return (
                <Pressable
                  key={x.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    if (on) return;
                    haptic.select();
                    joinStore.set({ signScript: x.id, ...(d.localByHand ? {} : { shopLocal: transliterate(d.shopName, x.id) }) });
                  }}
                  hitSlop={4}
                >
                  <Chip tone={on ? "ink" : "plain"} height={36} size={14} style={{ paddingHorizontal: 12 }}>
                    {x.label}
                  </Chip>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          ref={localRef}
          label={`Shop name in ${SIGN_SCRIPTS.find((x) => x.id === script)?.label}`}
          placeholder={transliterate("Sri Sai Tiffins", script)}
          value={d.shopLocal}
          editable={!!d.localByHand}
          onChangeText={(shopLocal) => joinStore.set({ shopLocal })}
          next={addressRef}
          hint={d.localByHand ? "Type it the way your signboard spells it" : "Written for you from the English name. Tap Fix the spelling to change it"}
        />
        {!d.localByHand && (
          <Pressable accessibilityRole="button" onPress={() => joinStore.set({ localByHand: true })} hitSlop={8}>
            <Text size={15} weight={600} style={{ textDecorationLine: "underline" }}>
              Fix the spelling
            </Text>
          </Pressable>
        )}
        <View style={{ gap: 8 }}>
          <Text size={15} weight={600} lh={1.4}>
            What kind of shop?
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="What kind of shop?" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {KINDS.map((k) => {
              const on = k.value === d.kind;
              return (
                <Pressable
                  key={k.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    if (on) return;
                    haptic.select();
                    joinStore.set({ kind: k.value });
                  }}
                  hitSlop={4}
                >
                  <Chip tone={on ? "ink" : "plain"} height={36} size={14} style={{ paddingHorizontal: 12 }}>
                    {k.label}
                  </Chip>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          ref={addressRef}
          label="Shop address" placeholder="Shop 4, 100 Feet Road, Indiranagar, Bengaluru"
          value={d.address}
          onChangeText={(address) => joinStore.set({ address })}
          pre={<Icon name="pin" size={18} />}
          autoComplete="street-address"
          textContentType="fullStreetAddress"
          next={pinRef}
          hint="Customers see this address"
          error={show("address")}
        />
        <Field
          ref={pinRef}
          label="Pincode" placeholder="560038"
          value={d.pincode}
          onChangeText={(text) => joinStore.set({ pincode: text.replace(/\D/g, "").slice(0, 6) })}
          keyboardType="number-pad"
          autoComplete="postal-code"
          textContentType="postalCode"
          maxLength={6}
          next={askPhone ? phoneRef : undefined}
          returnKeyType={askPhone ? "next" : "done"}
          style={{ maxWidth: 200 }}
          error={show("pincode")}
        />
        {askPhone && (
          <Field
            ref={phoneRef}
            label="Shop's mobile number" placeholder="98765 43210"
            value={d.phone}
            // Typing here keeps the field on screen once the number is good.
            onChangeText={(text) => joinStore.set({ phone: formatPhoneInput(text), another: true })}
            pre={<FieldPrefix>+91</FieldPrefix>}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel-national"
            maxLength={11}
            returnKeyType="done"
            hint="Customers call this number, and our team checks it before your shop goes live"
            error={show("phone")}
            testID="shop-phone"
          />
        )}
        <HoursPicker
          label="Opening hours"
          value={d.hours}
          onChange={(hours, problem) => {
            joinStore.set({ hours });
            setHoursIssue(problem);
          }}
          error={show("hours")}
          hint="Customers can order only while you are open"
          testID="hours"
        />
        <Text weight={600} style={{ marginTop: 4 }}>
          Shop pin
        </Text>
        <PinCard
          pin={d.geo}
          reach={d.reachKm}
          address={[d.address, d.pincode].filter((v) => v.trim()).join(", ")}
          onPin={(geo, place) => {
            // The map's address fills the address and pincode only where nothing is typed yet.
            const fill = { ...(!d.address.trim() && addressOf(place) ? { address: addressOf(place) } : {}), ...(!d.pincode.trim() && place?.pincode ? { pincode: place.pincode } : {}) };
            joinStore.set({ geo, ...fill });
            if (fill.address || fill.pincode) toast("Address filled from the map, check it and add the shop number", { tone: "ok", ms: 4500 });
            else if (place) toast(`Pin set near ${place.name}`, { tone: "ok" });
          }}
          onReach={(reachKm) => joinStore.set({ reachKm })}
        />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 }} accessibilityLabel="Your signboard preview">
        <ShopBoard local={d.shopLocal.trim()} name={d.shopName.trim() || "Your shop"} script={scriptOf(d.shopLocal)} size={15} localSize={16} style={{ maxWidth: "70%" }} />
        <Muted size={13}>Your signboard preview</Muted>
      </View>
    </Screen>
  );
}

function scriptOf(text: string): "te" | "kn" | "hi" {
  if (/[ಀ-೿]/.test(text)) return "kn";
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  return "te";
}

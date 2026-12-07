import { useRef, useState } from "react";
import { Pressable, View, type TextInput } from "react-native";
import { Button, color, ErrorText, Field, haptic, Muted, Panel, radius, Screen, Seg, Sheet, Text, toast } from "@/ui";
import { useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Choices, LeaveSheet, TitleBar, goBack, useLeaveGuard } from "@/screens/business/parts";
import { addDays, isoLabel, nextSaturday, offerErrors, offerPreview, todayIso, type OfferField, type OfferForm } from "@/screens/business/ops";
import { readOps, setOps } from "@/screens/business/ops-store";

/**
 * B33 New offer: the code, % or ₹ off, the minimum order, the days it runs and uses per customer,
 * with a live preview of what the customer pays. Percent offers are saved with offer.add (the
 * checkout sees them at once); rupee-off offers and the dates stay on this phone, as on the website.
 */
export default function OfferEditor() {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const client = useClient();
  const now = useClock(60_000);
  const [today] = useState(() => todayIso(Date.now()));
  const [initial] = useState<OfferForm>(() => {
    const start = nextSaturday(Date.now());
    return { code: "SAT15", kind: 0, discount: "15", min: "200", starts: start, ends: start, per: "1" };
  });
  const [form, setForm] = useState<OfferForm>(initial);
  const [touched, setTouched] = useState<Partial<Record<OfferField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [picking, setPicking] = useState<"starts" | "ends" | null>(null);
  const codeRef = useRef<TextInput>(null);
  const discountRef = useRef<TextInput>(null);
  const minRef = useRef<TextInput>(null);
  const perRef = useRef<TextInput>(null);

  const taken = [
    ...Object.values(world.offers)
      .filter((o) => o.shopId === shopId)
      .map((o) => o.code),
    ...(shopId ? readOps(shopId).rupeeOffers.map((o) => o.code) : []),
  ];
  const errors = offerErrors(form, taken, today);
  const show = (f: OfferField) => (submitted || touched[f] ? errors[f] : undefined);
  const set = (f: OfferField) => (text: string) =>
    setForm((v) => ({ ...v, [f]: f === "code" ? text.toUpperCase().replace(/\s/g, "") : f === "discount" || f === "min" || f === "per" ? text.replace(/[^\d.]/g, "") : text }));
  const blur = (f: OfferField) => () => setTouched((t) => ({ ...t, [f]: true }));
  const preview = offerPreview(form);
  const changed = (Object.keys(initial) as OfferField[]).filter((k) => String(form[k]) !== String(initial[k])).length;
  const guard = useLeaveGuard(changed > 0);

  const save = () => {
    setSubmitted(true);
    const first = (["code", "discount", "min", "starts", "ends", "per"] as OfferField[]).find((f) => errors[f]);
    if (first) {
      haptic.error();
      const refs: Partial<Record<OfferField, typeof codeRef>> = { code: codeRef, discount: discountRef, min: minRef, per: perRef };
      refs[first]?.current?.focus();
      return false;
    }
    if (!shopId) return false;
    const code = form.code.trim().toUpperCase();
    if (form.kind === 1) {
      setOps(shopId, (s) => ({ rupeeOffers: [...s.rupeeOffers, { code, title: preview.title, rupees: preview.disc, minOrder: Math.round(preview.min * 100), active: true, uses: 0 }] }));
    } else if (!client.mutate("offer.add", { shopId, code, title: preview.title, percent: preview.disc, minOrder: Math.round(preview.min * 100) }).ok) {
      return false;
    }
    setOps(shopId, (s) => ({ offerMeta: { ...s.offerMeta, [code]: { starts: form.starts, ends: form.ends, perCustomer: Number(form.per) } } }));
    haptic.success();
    toast(`${code} is on. Customers can use it at checkout.`, { tone: "ok" });
    goBack(routes.business.offers as string);
    return true;
  };

  const days = Array.from({ length: 60 }, (_, i) => addDays(todayIso(now), i));
  const dateBox = (f: "starts" | "ends", label: string) => (
    <View style={{ flex: 1, gap: 8 }}>
      <Text size={15} weight={600} lh={1.4}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${isoLabel(form[f], true)}. Change`}
        onPress={() => setPicking(f)}
        style={{ height: 48, borderRadius: radius.control, borderWidth: show(f) ? 2 : 1, borderColor: show(f) ? color.alert : color.rule, paddingHorizontal: 16, justifyContent: "center" }}
      >
        <Text>{isoLabel(form[f])}</Text>
      </Pressable>
      {show(f) ? <ErrorText>{show(f)}</ErrorText> : null}
    </View>
  );

  return (
    <Screen
      pad={[48, 20, 0]}
      dock={
        <Button size="lg" full haptic="none" onPress={save} testID="turn-on-offer">
          Turn on offer
        </Button>
      }
    >
      <TitleBar title="New offer" backTo={routes.business.offers as string} onBack={() => guard.ask() || goBack(routes.business.offers as string)} />
      <Field
        ref={codeRef}
        label="Code customers type"
        value={form.code}
        onChangeText={set("code")}
        onBlur={blur("code")}
        error={show("code")}
        hint="Letters and numbers, no spaces"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={12}
        next={discountRef}
        style={{ marginTop: 8 }}
      />
      <Seg items={["% off", "₹ off"]} index={form.kind} onChange={(kind) => setForm((v) => ({ ...v, kind }))} label="Kind of discount" style={{ marginTop: 16 }} />
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: 12 }}>
        <Field
          ref={discountRef}
          label="Discount"
          value={form.discount}
          onChangeText={set("discount")}
          onBlur={blur("discount")}
          error={show("discount")}
          keyboardType="decimal-pad"
          pre={form.kind === 1 ? <Text weight={600}>₹</Text> : undefined}
          post={form.kind === 1 ? undefined : <Text>%</Text>}
          next={minRef}
          style={{ flex: 1 }}
        />
        <Field
          ref={minRef}
          label="Minimum order"
          value={form.min}
          onChangeText={set("min")}
          onBlur={blur("min")}
          error={show("min")}
          keyboardType="number-pad"
          pre={<Text weight={600}>₹</Text>}
          next={perRef}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: 12 }}>
        {dateBox("starts", "Starts")}
        {dateBox("ends", "Ends")}
      </View>
      <Field
        ref={perRef}
        label="Uses per customer"
        value={form.per}
        onChangeText={set("per")}
        onBlur={blur("per")}
        error={show("per")}
        keyboardType="number-pad"
        maxLength={2}
        returnKeyType="done"
        onSubmitEditing={save}
        style={{ marginTop: 16 }}
      />
      <Panel
        style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}
        accessibilityLabel={`Preview: ${preview.headline} On a ₹${preview.sample} order the customer pays ₹${preview.pays}.`}
      >
        <Text size={14} lh={1.5}>
          Preview:{" "}
          <Text size={14} weight={700}>
            {preview.headline}
          </Text>{" "}
          On a ₹{preview.sample} order the customer pays ₹{preview.pays}.
        </Text>
      </Panel>
      <Muted size={13} style={{ marginTop: 8 }}>
        {form.kind === 1 ? "Rupee-off offers and the days stay on this phone for now" : "The days and uses per customer stay on this phone for now"}
      </Muted>

      <Sheet open={picking !== null} onClose={() => setPicking(null)} label={picking === "starts" ? "Start day" : "End day"} title={picking === "starts" ? "Starts" : "Ends"}>
        <Choices
          items={days.map((d) => isoLabel(d, true))}
          index={days.indexOf(picking ? form[picking] : "")}
          onPick={(i) => {
            const f = picking;
            if (!f) return;
            setForm((v) => ({ ...v, [f]: days[i], ...(f === "starts" && v.ends < days[i] ? { ends: days[i] } : {}) }));
            setTouched((t) => ({ ...t, [f]: true }));
            setPicking(null);
          }}
        />
      </Sheet>
      <LeaveSheet
        open={guard.asking}
        count={changed}
        onClose={guard.close}
        onSave={() => {
          guard.close();
          save();
        }}
        onLeave={() => {
          guard.close();
          goBack(routes.business.offers as string);
        }}
      />
    </Screen>
  );
}

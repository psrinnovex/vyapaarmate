import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { Act, Button, Chip, color, haptic, Muted, Night, Panel, Screen, Sheet, Switch, Text, toast } from "@/ui";
import { useAccount } from "@/sync";
import { routes } from "@/routes";
import { goBack, LeaveSheet, useLeaveGuard } from "@/screens/business/parts";
import { ChoiceCards, SettingRow } from "@/screens/business/forms";
import { MitraHead, Title, useMitraData } from "@/screens/mitra/parts";
import { DEFAULT_SETTINGS, mitraStore, SEND_AT, VOICES, type MitraSettings } from "@/screens/mitra/store";

type Key = keyof MitraSettings;

const PICKS: { key: "sendAt" | "voice"; label: string; title: string; options: string[] }[] = [
  { key: "sendAt", label: "Send at", title: "When the morning plan comes", options: SEND_AT },
  { key: "voice", label: "Language and voice", title: "Language and voice", options: VOICES },
];

const TIPS: { key: Key; title: string }[] = [
  { key: "prepAndStock", title: "Prep and stock" },
  { key: "staffByHour", title: "Staff by hour" },
  { key: "pricesAndCombos", title: "Prices and combos" },
  { key: "regularsAndOffers", title: "Regulars and offers" },
];

const DATA: { key: Key; title: string; sub: string }[] = [
  { key: "useWhatSimilarShops", title: "Use what similar shops share", sub: "Totals from shops that opted in, 10 or more per total. Mitra reads only your orders for now." },
  { key: "shareMyTotals", title: "Share my totals to help similar shops", sub: "Off unless you turn it on. Daily item totals only, never customers. Doesn't change your price." },
  { key: "keepVoice", title: "Keep my voice recordings", sub: "Off: we turn speech into text, then delete the audio" },
];

/**
 * AI7 Mitra settings: when the morning plan comes and in what language, which tips show, and what
 * happens to the shop's data. Changes wait for Save (a bar slides up); leaving with changes asks
 * first. Delete what Mitra learned makes forecasts start again from today's orders.
 */
export default function MitraSettingsScreen() {
  const { shopId, mitra } = useMitraData();
  const { account } = useAccount();
  const owner = account?.role !== "staff";
  const saved = { ...DEFAULT_SETTINGS, ...mitra.settings };
  const [edits, setEdits] = useState<Partial<MitraSettings>>({});
  const [pick, setPick] = useState<(typeof PICKS)[number] | null>(null);
  const [wipe, setWipe] = useState(false);
  const value = { ...saved, ...edits };
  const changed = (Object.keys(edits) as Key[]).filter((k) => edits[k] !== saved[k]);
  const dirty = changed.length > 0;
  const guard = useLeaveGuard(dirty);
  const back = routes.business.mitra.accuracy as string;

  const set = <K extends Key>(key: K, v: MitraSettings[K]) => setEdits((e) => ({ ...e, [key]: v }));
  const save = () => {
    if (!shopId || !dirty) return;
    const store = mitraStore(shopId);
    const before = store.get().settings;
    store.set((s) => ({ ...s, settings: { ...before, ...edits } }));
    setEdits({});
    haptic.success();
    toast("Saved", { tone: "ok", action: { label: "Undo", onPress: () => store.set((s) => ({ ...s, settings: before })) } });
  };
  const clear = () => {
    if (!shopId) return;
    const store = mitraStore(shopId);
    const before = store.get();
    store.set((s) => ({ ...s, since: Date.now(), tests: [], skipped: {} }));
    setWipe(false);
    haptic.success();
    toast("Done. Mitra starts learning again from today's orders.", { tone: "ok", ms: 5000, action: { label: "Undo", onPress: () => store.set(before) } });
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        dirty ? (
          <Night style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingLeft: 16, paddingRight: 8 }}>
            <Text size={15} style={{ flex: 1 }}>
              {changed.length === 1 ? "1 change not saved" : `${changed.length} changes not saved`}
            </Text>
            <Button size="sm" tone="ghost" onPress={() => setEdits({})}>
              Discard
            </Button>
            <Button size="sm" haptic="none" onPress={save} testID="save">
              Save
            </Button>
          </Night>
        ) : undefined
      }
    >
      <Stack.Screen options={{ gestureEnabled: !dirty }} />
      <MitraHead title="Mitra settings" backTo={back} onBack={() => !guard.ask() && goBack(back)} right={<Chip tone="ink">Owner only</Chip>} />
      {!owner ? (
        <Muted size={14} style={{ marginTop: 4 }}>
          Only the owner can change these
        </Muted>
      ) : null}

      <Title style={{ marginTop: 12 }}>Morning plan</Title>
      {PICKS.map((p, i) => (
        <SettingRow
          key={p.key}
          title={p.label}
          sub={value[p.key]}
          divider={i < PICKS.length - 1}
          right={owner ? <Text><Act onPress={() => setPick(p)}>Change</Act></Text> : undefined}
        />
      ))}

      <Title style={{ marginTop: 16 }}>Tips to show</Title>
      {TIPS.map((t, i) => (
        <SettingRow key={t.key} title={t.title} divider={i < TIPS.length - 1} right={<Switch on={Boolean(value[t.key])} label={t.title} disabled={!owner} onChange={(v) => set(t.key, v)} />} />
      ))}

      <Title style={{ marginTop: 16 }}>Your data</Title>
      {DATA.map((d, i) => (
        <SettingRow key={d.key} title={d.title} sub={d.sub} divider={i < DATA.length - 1} right={<Switch on={Boolean(value[d.key])} label={d.title} disabled={!owner} onChange={(v) => set(d.key, v)} />} />
      ))}

      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 12 }}>
        <Text size={14} lh={1.5}>
          Mitra never changes prices, stock or messages by itself. Every tip waits for your tap.
        </Text>
      </Panel>
      {owner ? (
        <Text size={14} style={{ marginTop: 12 }}>
          <Act onPress={() => setWipe(true)} color={color.alert}>
            Delete what Mitra learned about my shop
          </Act>
        </Text>
      ) : null}
      <View style={{ height: 8 }} />

      <Sheet open={pick !== null} onClose={() => setPick(null)} label={pick?.title ?? "Choose"} title={pick?.title}>
        {pick ? (
          <ChoiceCards
            label={pick.label}
            value={value[pick.key]}
            first={12}
            options={pick.options.map((o) => ({ value: o, title: o }))}
            onPick={(v) => {
              set(pick.key, v);
              setPick(null);
            }}
          />
        ) : null}
      </Sheet>

      <Sheet open={wipe} onClose={() => setWipe(false)} label="Delete what Mitra learned" title="Delete what Mitra learned?">
        <Text size={15} lh={1.5} style={{ marginTop: 8 }}>
          Forecasts, tips and tests start again from zero. Your orders, bills and customers stay. Forecasts come back after 3 days of new orders and get steadier over about four weeks.
        </Text>
        <View style={{ gap: 8, marginTop: 20 }}>
          <Button size="lg" full tone="danger" haptic="none" onPress={clear}>
            Delete what it learned
          </Button>
          <Button full tone="ghost" onPress={() => setWipe(false)}>
            Cancel
          </Button>
        </View>
      </Sheet>

      <LeaveSheet
        open={guard.asking}
        count={changed.length}
        onClose={guard.close}
        onSave={() => {
          save();
          guard.close();
          goBack(back);
        }}
        onLeave={() => {
          setEdits({});
          guard.close();
          goBack(back);
        }}
      />
    </Screen>
  );
}

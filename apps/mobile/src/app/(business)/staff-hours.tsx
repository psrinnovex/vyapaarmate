import { useRef, useState } from "react";
import { Pressable, View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Act, Button, Chip, ChipFilter, color, DateField, ErrorText, Field, FlashOnChange, Headline, haptic, IconButton, Muted, Screen, Switch, Text, TimeField, toast } from "@/ui";
import { routes } from "@/routes";
import { bookingsToMove, DAY_WORD, DAYS, dayError, newPerson, offRange, summary, type Day, type DayHours, type Person, type TimeOff } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { salonStore, useLocal } from "@/screens/business/stores";
import { todayIso } from "@/screens/business/ops";

const SLOTS = [10, 15, 20, 30, 45, 60];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const leave = () => (router.canGoBack() ? router.back() : router.replace(routes.business.bookings));

/**
 * B22 Staff hours and time off: each weekday on or off with its hours and break, time off with
 * the bookings it affects, and the booking slot length. Kept on this phone until staff hours
 * have a table on the server; the booking calendar uses them at once.
 */
export default function StaffHours() {
  const params = useLocalSearchParams<{ who?: string }>();
  const { shop, fits } = useShop("service");
  const salon = useLocal(salonStore);
  const saved = salon.people.find((p) => p.id === params.who) ?? salon.people[salon.people.length - 1];
  if (!fits) return <NotForThisShop title="Staff hours are for salons and clinics" text="This shop takes orders, so there are no booking hours to set" />;
  if (params.who === "new" || !saved) return <AddPerson shopName={shop?.name ?? "the salon"} />;
  return <PersonHours saved={saved} />;
}

/** A new person at the salon: a name and what they do; their hours come next. */
function AddPerson({ shopName }: { shopName: string }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("Stylist");
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    if (name.trim().length < 2) {
      setError("Write the person's name");
      haptic.error();
      return;
    }
    const id = `p${Date.now().toString(36)}`;
    salonStore.set((s) => ({ ...s, people: [...s.people, newPerson(id, name.trim(), role.trim() || "Stylist")] }));
    haptic.success();
    toast(`${name.trim()} added, now set their hours`, { tone: "ok" });
    router.setParams({ who: id });
  };
  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <Button size="lg" tone="ink" full haptic="none" onPress={add} testID="add-person">
          Add person
        </Button>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" onPress={leave} style={{ marginLeft: -10 }} />
        <Headline size={26} style={{ flex: 1 }}>
          Add a person
        </Headline>
      </View>
      <Muted size={14}>Someone who takes bookings at {shopName}</Muted>
      <Field label="Name" value={name} onChangeText={(v) => (setName(v), setError(null))} error={error} autoFocus returnKeyType="next" style={{ marginTop: 16 }} />
      <Field label="What they do" value={role} onChangeText={setRole} returnKeyType="done" onSubmitEditing={add} style={{ marginTop: 12 }} />
    </Screen>
  );
}

function PersonHours({ saved }: { saved: Person }) {
  const { world, shop, shopId } = useShop("service");
  const salon = useLocal(salonStore);
  const [draft, setDraft] = useState<Person | null>(null);
  const [tried, setTried] = useState(false);
  const [adding, setAdding] = useState<TimeOff | null>(null);
  const [offError, setOffError] = useState("");
  const [slotPick, setSlotPick] = useState(false);
  const whyRef = useRef<TextInput>(null);
  const [today] = useState(() => todayIso(Date.now()));

  const p = draft && draft.id === saved.id ? draft : saved;
  const errors = Object.fromEntries(DAYS.map((k) => [k, dayError(p.week[k])])) as Record<Day, string>;

  const save = () => {
    setTried(true);
    const bad = DAYS.find((k) => errors[k]);
    if (bad) {
      haptic.error();
      toast(`${DAY_WORD[bad]}: ${errors[bad]}`, { tone: "bad" });
      return;
    }
    salonStore.set((s) => ({ ...s, people: s.people.map((x) => (x.id === p.id ? p : x)) }));
    setDraft(null);
    haptic.success();
    toast(`${p.name}'s hours saved. The booking calendar uses them now.`, { tone: "ok" });
    leave();
  };

  const addOff = () => {
    if (!adding) return;
    if (!datePattern.test(adding.from) || !datePattern.test(adding.to) || adding.to < adding.from) {
      setOffError("Choose the first and the last day off");
      haptic.error();
      return;
    }
    setDraft({ ...p, off: [...p.off, { ...adding, why: adding.why.trim() || "Time off" }].sort((a, b) => a.from.localeCompare(b.from)) });
    setAdding(null);
    setOffError("");
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <Button size="lg" tone="ink" full haptic="none" onPress={save} testID="save-hours">
          Save hours
        </Button>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="back" label="Back" onPress={leave} style={{ marginLeft: -10 }} />
        <Headline size={26} style={{ flex: 1 }}>
          {p.name}&apos;s hours
        </Headline>
      </View>
      <Muted size={14}>
        {p.role} at {shop?.name ?? "the salon"}
      </Muted>
      <ChipFilter label="Whose hours" index={salon.people.indexOf(saved)} onChange={(i) => router.setParams({ who: salon.people[i].id })} items={salon.people.map((x) => ({ label: x.name }))} style={{ marginTop: 12 }} />
      <Text size={15} style={{ marginTop: 8 }}>
        <Act onPress={() => router.setParams({ who: "new" })}>Add person</Act>
      </Text>
      <Text weight={600} style={{ marginTop: 16 }}>
        Every week
      </Text>
      {DAYS.map((k) => (
        <DayRow key={`${p.id}-${k}`} day={k} d={p.week[k]} error={tried || p.week[k] !== saved.week[k] ? errors[k] : ""} onChange={(d) => setDraft({ ...p, week: { ...p.week, [k]: d } })} />
      ))}
      <Text weight={600} style={{ marginTop: 16 }}>
        Time off
      </Text>
      {p.off.map((o, i) => {
        const n = bookingsToMove(world, shopId, salon, p, o);
        return (
          <View key={`${o.from}-${i}`} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
            <View style={{ flex: 1 }}>
              <Text>{offRange(o)}</Text>
              <Muted size={14}>{o.why}</Muted>
            </View>
            <Chip tone={n ? "wait" : "ok"}>{n ? `${n} ${n === 1 ? "booking" : "bookings"} to move` : "No bookings to move"}</Chip>
            <Text size={14}>
              <Act onPress={() => setDraft({ ...p, off: p.off.filter((_, j) => j !== i) })} accessibilityLabel={`Remove time off from ${o.from}`}>
                Remove
              </Act>
            </Text>
          </View>
        );
      })}
      {adding ? (
        <View style={{ gap: 12, paddingVertical: 8 }}>
          <DateField
            label="First day off"
            value={adding.from}
            min={today}
            // A last day before the new first day moves with it.
            onChange={(from) => setAdding({ ...adding, from, to: !adding.to || adding.to < from ? from : adding.to })}
            invalid={Boolean(offError)}
            testID="off-from"
          />
          <DateField label="Last day off" value={adding.to} min={adding.from || today} onChange={(to) => setAdding({ ...adding, to })} invalid={Boolean(offError)} testID="off-to" />
          <Field ref={whyRef} label="Reason (only your team sees it)" value={adding.why} onChangeText={(t) => setAdding({ ...adding, why: t })} returnKeyType="done" onSubmitEditing={addOff} />
          {offError ? <ErrorText>{offError}</ErrorText> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button size="sm" tone="ink" onPress={addOff}>
              Add time off
            </Button>
            <Button
              size="sm"
              tone="out"
              onPress={() => {
                setAdding(null);
                setOffError("");
              }}
            >
              Cancel
            </Button>
          </View>
        </View>
      ) : (
        <Text style={{ paddingVertical: 8 }}>
          <Act weight={600} onPress={() => setAdding({ from: "", to: "", why: "" })}>
            Add time off
          </Act>
        </Text>
      )}
      <Text weight={600} style={{ marginTop: 12 }}>
        Booking slots every
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", height: 48, borderWidth: 1, borderColor: color.rule, borderRadius: 6, paddingHorizontal: 16, marginTop: 8 }}>
        <Text style={{ flex: 1 }}>{p.slot} minutes</Text>
        <Text>
          <Act weight={600} onPress={() => setSlotPick(!slotPick)}>
            Change
          </Act>
        </Text>
      </View>
      {slotPick && (
        <ChipFilter
          label="Booking slots every"
          index={SLOTS.indexOf(p.slot)}
          onChange={(i) => {
            setDraft({ ...p, slot: SLOTS[i] });
            setSlotPick(false);
          }}
          items={SLOTS.map((m) => ({ label: `${m} minutes` }))}
          style={{ marginTop: 8 }}
        />
      )}
      {draft && draft.id === saved.id && (
        <Muted size={13} style={{ marginTop: 12 }}>
          Changes are not saved yet
        </Muted>
      )}
    </Screen>
  );
}

function DayRow({ day, d, onChange, error }: { day: Day; d: DayHours; onChange: (d: DayHours) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  const field = (key: keyof Omit<DayHours, "on">, label: string, start: string) => (
    <TimeField
      label={label}
      name={`${DAY_WORD[day]}, ${label.toLowerCase()}`}
      value={d[key]}
      start={start}
      onChange={(t) => onChange({ ...d, [key]: t })}
      placeholder={key.startsWith("break") ? "No break" : "Choose"}
      invalid={Boolean(error)}
      style={{ flexBasis: "47%", flexGrow: 1 }}
    />
  );
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: color.rule }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
        <Text weight={600} style={{ width: 44 }}>
          {DAY_WORD[day]}
        </Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, disabled: !d.on }} accessibilityLabel={`${DAY_WORD[day]}: ${summary(d)}. Change the hours`} disabled={!d.on} onPress={() => setOpen(!open)} style={{ flex: 1 }}>
          <FlashOnChange value={summary(d)}>
            <Text size={15} muted={!d.on}>
              {summary(d)}
            </Text>
          </FlashOnChange>
        </Pressable>
        <Switch
          on={d.on}
          label={`Works on ${DAY_WORD[day]}`}
          onChange={(on) => {
            onChange({ ...d, on });
            if (!on) setOpen(false);
          }}
        />
      </View>
      {open && d.on && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 12 }}>
          {field("start", "From", "10:00")}
          {field("end", "To", "19:00")}
          {field("breakStart", "Break from", "14:00")}
          {field("breakEnd", "Break to", "14:30")}
          {d.breakStart || d.breakEnd ? (
            <Text size={15} style={{ flexBasis: "100%" }}>
              <Act weight={600} onPress={() => onChange({ ...d, breakStart: "", breakEnd: "" })}>
                No break this day
              </Act>
            </Text>
          ) : null}
          {error ? <ErrorText style={{ flexBasis: "100%" }}>{error}</ErrorText> : null}
        </View>
      )}
      {!open && error ? <ErrorText style={{ paddingBottom: 8 }}>{error}</ErrorText> : null}
    </View>
  );
}

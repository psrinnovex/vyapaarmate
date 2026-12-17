import { forwardRef, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { inr } from "@shared/sync/format";
import { Act, Button, Card, Chip, ErrorText, Field, FieldPrefix, FlashOnChange, Headline, haptic, Muted, Panel, Rule, Screen, Slip, Text, toast } from "@/ui";
import { feeFromRupees, newDoctor, type Doctor } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { clinicStore, useLocal } from "@/screens/business/stores";

/**
 * B58 Doctors (clinic): each doctor's registration, fees, weekly hours, today's queue and leave.
 * Tap a doctor to edit; each field saves when you leave it. Kept on this phone until doctors have
 * a table on the server.
 */
export default function Doctors() {
  const { fits } = useShop("clinic");
  const clinic = useLocal(clinicStore);
  const [selId, setSelId] = useState<string | null>(null);
  if (!fits) return <NotForThisShop title="Doctors are for clinics" text="This shop takes orders, so there are no doctors to set up" />;
  const sel = clinic.doctors.find((d) => d.id === selId) ?? clinic.doctors[0];

  const add = () => {
    const id = `d${Date.now().toString(36)}`;
    clinicStore.set((c) => ({ ...c, doctors: [...c.doctors, newDoctor(id)] }));
    setSelId(id);
    haptic.success();
    toast("Doctor added. Fill in their details below.", { tone: "ok" });
  };

  return (
    <Screen back>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Headline size={32} style={{ flex: 1 }}>
          Doctors
        </Headline>
        <Button size="sm" tone="ink" icon="plus" onPress={add}>
          Add doctor
        </Button>
      </View>
      {!sel && (
        <Muted style={{ marginTop: 16 }} lh={1.5}>
          No doctors yet, add each doctor with their council registration so patients know who treats them
        </Muted>
      )}
      <View accessibilityLabel="Doctors at the clinic" style={{ marginTop: 8 }}>
        {clinic.doctors.map((d) => {
          const on = d.id === sel?.id;
          const Box = on ? Slip : Card;
          return (
            <Box key={d.id} role="button" accessibilityLabel={`${d.name}${on ? ", selected" : ""}`} onPress={() => setSelId(d.id)} style={{ padding: on ? 14 : 15, marginTop: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <Text weight={600} style={{ flexShrink: 1 }}>
                  {d.name}
                </Text>
                {d.leaveUntil ? <Chip tone="wait">{`On leave till ${d.leaveUntil}`}</Chip> : <Chip tone="ok">{clinic.onDuty === d.id ? "On today's queue" : "Seeing patients"}</Chip>}
              </View>
              <Muted size={14}>{d.qualifications}</Muted>
              <Text size={14} style={{ marginTop: 4 }}>
                {d.reg ? `APMC ${d.reg}` : "Registration number not added"}, fee {inr(d.fee)}, {d.days}, {d.hours}
              </Text>
            </Box>
          );
        })}
      </View>
      {sel && <Editor key={sel.id} doctor={sel} onDuty={clinic.onDuty === sel.id} />}
    </Screen>
  );
}

function Editor({ doctor, onDuty }: { doctor: Doctor; onDuty: boolean }) {
  const [editing, setEditing] = useState<"" | "week" | "queue" | "leave">("");
  const r0 = useRef<TextInput>(null);
  const r1 = useRef<TextInput>(null);
  const r2 = useRef<TextInput>(null);
  const r3 = useRef<TextInput>(null);
  const r4 = useRef<TextInput>(null);
  const r5 = useRef<TextInput>(null);
  const update = (patch: Partial<Doctor>, word = "Saved") => {
    clinicStore.set((c) => ({ ...c, doctors: c.doctors.map((d) => (d.id === doctor.id ? { ...d, ...patch } : d)) }));
    toast(word, { tone: "ok" });
  };
  return (
    <View style={{ marginTop: 24 }} accessibilityLabel={`${doctor.name}'s details`}>
      <FlashOnChange value={doctor.name}>
        <Headline size={22}>{doctor.name}</Headline>
      </FlashOnChange>
      <View style={{ gap: 12, marginTop: 8 }}>
        <SaveField
          ref={r0}
          next={r1}
          label="Name as registered"
          value={doctor.registered}
          onSave={(v) => {
            if (v.trim().length < 4) return "Write the name as it appears on the council register";
            update({ registered: v.trim(), name: `Dr. ${v.trim().replace(/^Dr\.?\s*/i, "")}` });
            return null;
          }}
        />
        <SaveField ref={r1} next={r2} label="Qualifications" value={doctor.qualifications} onSave={(v) => (v.trim().length < 3 ? "Add at least one recognised qualification, like MBBS" : (update({ qualifications: v.trim() }), null))} />
        <SaveField ref={r2} next={r3} label="Medical council" value={doctor.council} onSave={(v) => (v.trim().length < 3 ? "Name the council that registered the doctor" : (update({ council: v.trim() }), null))} />
        <SaveField
          ref={r3}
          next={r4}
          label="Registration number"
          value={doctor.reg}
          autoCapitalize="characters"
          onSave={(v) => (v.trim() && !/^[A-Za-z0-9/-]{3,20}$/.test(v.trim()) ? "Use the number on the registration certificate (letters, digits, / or -)" : (update({ reg: v.trim() }), null))}
        />
        <SaveField ref={r4} next={r5} label="Consultation fee" money value={String(doctor.fee / 100)} onSave={(v) => (feeFromRupees(v) === null ? "Enter a fee in rupees, up to ₹10,000" : (update({ fee: feeFromRupees(v)! }), null))} />
        <SaveField ref={r5} label="Follow-up within 7 days" money value={String(doctor.followUp / 100)} onSave={(v) => (feeFromRupees(v) === null ? "Enter a fee in rupees, up to ₹10,000" : (update({ followUp: feeFromRupees(v)! }), null))} />
      </View>
      <Text weight={600} style={{ marginTop: 16 }}>
        Weekly hours
      </Text>
      {editing === "week" ? (
        <WeekForm doctor={doctor} onSave={(patch) => (update(patch, "Weekly hours saved"), setEditing(""))} onCancel={() => setEditing("")} />
      ) : (
        <Line title={doctor.days} sub={`${doctor.hours}, about ${doctor.perPatient} min a patient`} actions={[{ label: "Change", a11y: "Change weekly hours", onPress: () => setEditing("week") }]} />
      )}
      <Rule />
      {editing === "queue" ? (
        <OneField label="Today's queue" initial={doctor.queue} check={(v) => (v.trim().length < 5 ? "Say when the queue opens and when it closes" : null)} onSave={(v) => (update({ queue: v.trim() }, "Queue times saved"), setEditing(""))} onCancel={() => setEditing("")} />
      ) : (
        <Line
          title={`Today's queue${onDuty ? "" : " (another doctor)"}`}
          sub={doctor.queue}
          actions={[
            ...(!onDuty && !doctor.leaveUntil
              ? [{ label: "Put on today's queue", a11y: `Put ${doctor.name} on today's queue`, onPress: () => (clinicStore.set((c) => ({ ...c, onDuty: doctor.id })), toast(`${doctor.name} is on today's queue. The waiting-room screen shows the name.`, { tone: "ok" })) }]
              : []),
            { label: "Change", a11y: "Change today's queue", onPress: () => setEditing("queue") },
          ]}
        />
      )}
      <Rule />
      {editing === "leave" ? (
        <OneField label="On leave till (leave empty if working)" placeholder="For example: 1 Dec" initial={doctor.leaveUntil} check={() => null} onSave={(v) => (update({ leaveUntil: v.trim() }, v.trim() ? `${doctor.name} is on leave till ${v.trim()}` : `${doctor.name} is seeing patients`), setEditing(""))} onCancel={() => setEditing("")} />
      ) : (
        <Line title="Leave" sub={doctor.leaveUntil ? `On leave till ${doctor.leaveUntil}` : "Seeing patients"} actions={[{ label: "Change", a11y: "Change leave", onPress: () => setEditing("leave") }]} />
      )}
      <Panel style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12 }}>
        <Text size={14} lh={1.5}>
          Only qualifications your council recognises are shown. Fees are flat; no discounts or offers for consultations.
        </Text>
      </Panel>
    </View>
  );
}

function Line({ title, sub, actions }: { title: string; sub: string; actions: { label: string; a11y: string; onPress: () => void }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
      <View style={{ flex: 1 }}>
        <Text>{title}</Text>
        <Muted size={14}>{sub}</Muted>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {actions.map((a) => (
          <Text key={a.label}>
            <Act weight={600} onPress={a.onPress} accessibilityLabel={a.a11y}>
              {a.label}
            </Act>
          </Text>
        ))}
      </View>
    </View>
  );
}

/** A field that saves itself when you leave it (or press Next), and says what's wrong if it can't. */
const SaveField = forwardRef<TextInput, { label: string; value: string; onSave: (v: string) => string | null; money?: boolean; next?: React.RefObject<TextInput | null>; autoCapitalize?: "none" | "characters" }>(function SaveField({ label, value, onSave, money, next, autoCapitalize }, ref) {
  const [draft, setDraft] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const commit = () => {
    if (draft === null || draft === value) {
      setDraft(null);
      return;
    }
    const problem = onSave(draft);
    setErr(problem ?? "");
    if (problem) haptic.error();
    else setDraft(null);
  };
  return (
    <Field
      ref={ref}
      label={label}
      value={draft ?? value}
      onChangeText={(t) => {
        setDraft(t);
        if (err) setErr("");
      }}
      onBlur={commit}
      pre={money ? <FieldPrefix>₹</FieldPrefix> : undefined}
      keyboardType={money ? "number-pad" : "default"}
      autoCapitalize={autoCapitalize}
      next={next}
      returnKeyType={next ? "next" : "done"}
      onSubmitEditing={next ? undefined : commit}
      error={err}
    />
  );
});

function WeekForm({ doctor, onSave, onCancel }: { doctor: Doctor; onSave: (patch: Partial<Doctor>) => void; onCancel: () => void }) {
  const [days, setDays] = useState(doctor.days);
  const [hours, setHours] = useState(doctor.hours);
  const [per, setPer] = useState(String(doctor.perPatient));
  const [error, setError] = useState("");
  const hoursRef = useRef<TextInput>(null);
  const perRef = useRef<TextInput>(null);
  const save = () => {
    const n = Number(per);
    if (!days.trim() || !hours.trim() || !(n >= 5 && n <= 60)) {
      setError("Fill in the days, the hours and 5 to 60 minutes a patient");
      haptic.error();
      return;
    }
    onSave({ days: days.trim(), hours: hours.trim(), perPatient: n });
  };
  return (
    <View style={{ gap: 8, paddingVertical: 12 }}>
      <Field label="Days" value={days} onChangeText={setDays} next={hoursRef} height={44} autoFocus />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Field ref={hoursRef} label="Hours" value={hours} onChangeText={setHours} next={perRef} height={44} style={{ flex: 2 }} />
        <Field ref={perRef} label="Min each" value={per} onChangeText={setPer} keyboardType="number-pad" maxLength={2} returnKeyType="done" onSubmitEditing={save} height={44} style={{ flex: 1 }} />
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button size="sm" tone="ink" onPress={save}>
          Save
        </Button>
        <Button size="sm" tone="out" onPress={onCancel}>
          Cancel
        </Button>
      </View>
    </View>
  );
}

function OneField({ label, initial, placeholder, check, onSave, onCancel }: { label: string; initial: string; placeholder?: string; check: (v: string) => string | null; onSave: (v: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const save = () => {
    const problem = check(value);
    if (problem) {
      setError(problem);
      haptic.error();
      return;
    }
    onSave(value);
  };
  return (
    <View style={{ gap: 8, paddingVertical: 12 }}>
      <Field label={label} value={value} onChangeText={setValue} placeholder={placeholder} returnKeyType="done" onSubmitEditing={save} error={error} height={44} autoFocus />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button size="sm" tone="ink" onPress={save}>
          Save
        </Button>
        <Button size="sm" tone="out" onPress={onCancel}>
          Cancel
        </Button>
      </View>
    </View>
  );
}

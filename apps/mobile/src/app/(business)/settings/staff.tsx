import { useCallback, useEffect, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { Act, Arrive, Button, Chip, color, Field, FieldPrefix, Headline, haptic, Muted, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { SYNC_MODE } from "@/sync";
import { roleTone } from "@shared/roles";
import { routes } from "@/routes";
import { cleanMobile } from "@/screens/business/checks";
import { ChipChoice, TitleHead } from "@/screens/business/forms";
import { formatPhoneInput } from "@/screens/business/sign-in-flow";
import { useKeptAction } from "@/screens/business/settings/board";
import { ABILITIES, contactOf, DEMO_PEOPLE, isPhoneRole, ROLES, USES, type Person } from "@/screens/business/settings/team";
import { teamCall } from "@/screens/business/settings/team-api";

const remote = SYNC_MODE === "remote";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * B46 Staff and roles (the board is desktop-only; this is its phone layout): the people, Invite staff
 * (by mobile number, or by email for someone with no number), Edit (role, name, remove) and what each
 * role can do. Real data uses the team API;
 * changes save on the server (no Undo there). The demo keeps its sample team on the phone.
 */
export default function StaffSettings() {
  const [demoPeople, setDemoPeople] = useKeptAction<Person[]>("staff", DEMO_PEOPLE);
  const [team, setTeam] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditingNow] = useState<Person | "new" | null>(null);
  const [round, setRound] = useState(0);
  const setEditing = (next: Person | "new" | null) => {
    if (next) setRound((r) => r + 1);
    setEditingNow(next);
  };

  const load = useCallback(
    () =>
      teamCall("/api/v2/team")
        .then((people) => {
          setTeam(people);
          setFailed(null);
        })
        .catch((error: Error) => setFailed(error.message || "That didn't load. Try again.")),
    []
  );
  useEffect(() => {
    if (remote) void load();
  }, [load]);

  const people = remote ? team : demoPeople;

  return (
    <Screen pad={[48, 18, 0]} onRefresh={remote ? load : undefined}>
      <TitleHead title="Staff and roles" back={routes.business.more} />
      <Muted size={15} style={{ marginTop: 4 }}>
        Owners and managers use the phone app. Cashiers and receptionists use a shared counter screen with their own PIN.
      </Muted>
      <Button tone="ink" size="sm" icon="plus" style={{ marginTop: 12 }} onPress={() => setEditing("new")}>
        Invite staff
      </Button>
      <View style={{ marginTop: 8 }}>
        {!people && !failed && [0, 1, 2].map((i) => <Skeleton key={i} h={56} style={{ marginTop: 12 }} />)}
        {failed ? (
          <View style={{ paddingVertical: 12, gap: 8 }}>
            <Text>{failed}</Text>
            <Button tone="out" size="sm" icon="refresh" onPress={() => void load()}>
              Try again
            </Button>
          </View>
        ) : null}
        {people?.map((p, i) => (
          <Arrive key={p.id} from="fade">
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i < people.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text weight={600}>{p.name}</Text>
                  <Chip fill={roleTone(p.role)} height={24} size={12}>
                    {p.role}
                  </Chip>
                </View>
                {p.contact ? <Muted size={13}>{p.contact}</Muted> : null}
                <Muted size={13}>{p.last.startsWith("Invited") ? `${p.uses}, ${p.last.charAt(0).toLowerCase()}${p.last.slice(1)}` : `${p.uses}, last active ${p.last.charAt(0).toLowerCase()}${p.last.slice(1)}`}</Muted>
              </View>
              <Text>
                <Act color={roleTone(p.role).ink} onPress={() => setEditing(p)} accessibilityLabel={`Edit ${p.name}`}>
                  Edit
                </Act>
              </Text>
            </View>
          </Arrive>
        ))}
      </View>
      <Headline size={22} style={{ marginTop: 24 }}>
        What each role can do
      </Headline>
      <View style={{ marginTop: 8 }}>
        {ABILITIES.map((a, i) => (
          <View key={a.can} style={{ paddingVertical: 12, borderBottomWidth: i < ABILITIES.length - 1 ? 1 : 0, borderBottomColor: color.rule }}>
            <Text size={15}>{a.can}</Text>
            <Muted size={14}>{a.roles.join(", ")}</Muted>
          </View>
        ))}
      </View>
      <EditSheet
        editing={editing}
        round={round}
        onClose={() => setEditing(null)}
        people={people ?? []}
        setTeam={setTeam}
        setDemoPeople={setDemoPeople}
      />
    </Screen>
  );
}

type EditProps = { onClose: () => void; people: Person[]; setTeam: (p: Person[]) => void; setDemoPeople: (p: Person[]) => void };

const byEmail = (p: Person | "new") => p !== "new" && p.contact.includes("@");

/** The invite and edit sheet; it keeps showing the last person while it slides away. */
function EditSheet({ editing, round, ...rest }: EditProps & { editing: Person | "new" | null; round: number }) {
  const [shown, setShown] = useState(editing);
  if (editing && editing !== shown) setShown(editing);
  // A new invite starts with the mobile number; someone added by email is edited by email.
  const [mail, setMail] = useState(false);
  const [seen, setSeen] = useState(round);
  if (round !== seen) {
    setSeen(round);
    setMail(editing ? byEmail(editing) : false);
  }
  const isNew = shown === "new";
  const title = isNew ? (mail ? "Invite by email" : "Invite by phone number") : shown ? `Edit ${shown.name.replace(/ \(you\)$/, "")}` : "";
  return (
    <Sheet open={!!editing} onClose={rest.onClose} label={isNew ? "Invite staff" : "Edit staff"} title={title}>
      {shown ? <EditForm key={round} editing={shown} mail={mail} setMail={setMail} {...rest} /> : null}
    </Sheet>
  );
}

function EditForm({ editing, mail, setMail, onClose, people, setTeam, setDemoPeople }: EditProps & { editing: Person | "new"; mail: boolean; setMail: (on: boolean) => void }) {
  const [name, setName] = useState(editing === "new" ? "" : editing.name.replace(/ \(you\)$/, ""));
  const [phone, setPhone] = useState(editing !== "new" && editing.contact.startsWith("+91") ? formatPhoneInput(editing.contact.slice(4)) : "");
  const [email, setEmail] = useState(byEmail(editing) && editing !== "new" ? editing.contact : "");
  const [role, setRole] = useState(editing === "new" ? "Cashier" : editing.role);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const isNew = editing === "new";
  const owner = !isNew && editing.role === "Owner";

  const digits = cleanMobile(phone);
  const address = email.trim().toLowerCase();
  const nameProblem = name.trim().length < 2 ? "Add the full name." : null;
  const phoneProblem =
    owner || mail
      ? null
      : !digits
        ? remote && isNew
          ? "Add their mobile number, or invite them by email"
          : isPhoneRole(role)
            ? "Managers and service staff sign in with a mobile number or email"
            : null
        : digits.length !== 10 || !/^[6-9]/.test(digits)
          ? "Enter a 10-digit Indian mobile number."
          : null;
  const emailProblem = !mail || (remote && !isNew) ? null : emailPattern.test(address) ? null : "Enter an email address like name@gmail.com";

  const run = async (work: () => Promise<Person[]>, done: string) => {
    setBusy(true);
    try {
      setTeam(await work());
      haptic.success();
      toast(done, { tone: "ok" });
      onClose();
    } catch (error) {
      haptic.error();
      toast(error instanceof Error ? error.message : "That didn't save. Try again.", { tone: "bad", ms: 5000 });
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setTried(true);
    if (nameProblem || phoneProblem || emailProblem) return haptic.error();
    const before = people;
    const v = { name: name.trim(), phone: mail ? "" : digits, email: mail ? address : "", role };
    const contact = v.email || contactOf(v.phone);
    if (remote) {
      if (isNew && v.email) return void run(() => teamCall("/api/v2/team", "POST", { name: v.name, email: v.email, job: v.role }), `${v.name} added, a sign-in link is on its way to ${v.email}`);
      if (isNew) return void run(() => teamCall("/api/v2/team", "POST", { name: v.name, phone: v.phone, job: v.role }), `${v.name} added, they sign in with this phone number`);
      if (!isNew && !owner) return void run(() => teamCall(`/api/v2/team/${editing.id}`, "PATCH", { name: v.name, job: v.role }), "Saved");
      toast("The owner's details change in Shop profile", { tone: "info" });
      return onClose();
    }
    if (isNew) {
      setDemoPeople([...people, { id: `p${Date.now()}`, name: v.name, contact, role: v.role, uses: USES[v.role] ?? "Phone app", last: "Invited, not joined yet" }]);
      toast(`Invite sent to ${v.name} ${v.email ? "by email" : "on WhatsApp"} (demo)`, { tone: "ok", action: { label: "Undo", onPress: () => setDemoPeople(before) } });
    } else {
      setDemoPeople(people.map((p) => (p.id === editing.id ? { ...p, name: v.name, role: owner ? "Owner" : v.role, uses: owner ? p.uses : USES[v.role] ?? p.uses, contact: v.phone || v.email ? contact : p.contact } : p)));
      toast("Saved", { tone: "ok", action: { label: "Undo", onPress: () => setDemoPeople(before) } });
    }
    haptic.success();
    onClose();
  };

  const remove = (p: Person) => {
    if (remote) return void run(() => teamCall(`/api/v2/team/${p.id}`, "DELETE"), `${p.name} removed. Their phone is signed out.`);
    const before = people;
    setDemoPeople(people.filter((x) => x.id !== p.id));
    onClose();
    toast(`${p.name} removed. Their phone is signed out.`, { tone: "ok", action: { label: "Undo", onPress: () => setDemoPeople(before) } });
  };

  return (
      <View style={{ gap: 12 }}>
        <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" next={owner ? undefined : phoneRef} returnKeyType={owner ? "done" : "next"} onSubmitEditing={owner ? save : undefined} error={tried ? nameProblem : null} />
        {owner ? (
          <Muted size={14}>The owner&apos;s role and number change in Shop profile, with a code on the owner&apos;s phone.</Muted>
        ) : (
          <>
            <ChipChoice label="Role" value={role} options={ROLES} onPick={setRole} hint="See what each role can do below" />
            {mail ? (
              <Field
                ref={phoneRef}
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="name@gmail.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                editable={isNew || !remote}
                returnKeyType="done"
                onSubmitEditing={save}
                hint={remote && !isNew ? "To change their email, remove them and invite the new one" : "They sign in with this email and a code, no password needed"}
                error={tried ? emailProblem : null}
                testID="invite-email"
              />
            ) : (
              <Field
                ref={phoneRef}
                label="Mobile number"
                value={phone}
                onChangeText={(t) => setPhone(formatPhoneInput(t))}
                pre={<FieldPrefix>+91</FieldPrefix>}
                keyboardType="phone-pad"
                maxLength={11}
                editable={isNew || !remote}
                returnKeyType="done"
                onSubmitEditing={save}
                hint={remote && !isNew ? "To change their number, remove them and invite the new number" : remote ? "They sign in with this number and a code" : "Cashiers and receptionists can skip this: they get a PIN for the counter screen"}
                error={tried ? phoneProblem : null}
              />
            )}
            {isNew ? (
              <Text size={15}>
                <Act
                  weight={600}
                  onPress={() => {
                    setMail(!mail);
                    setTried(false);
                  }}
                >
                  {mail ? "Invite by mobile number instead" : "No mobile number? Invite by email"}
                </Act>
              </Text>
            ) : null}
          </>
        )}
        <Button size="lg" full busy={busy} onPress={save} haptic="none">
          {isNew ? "Send invite" : "Save"}
        </Button>
        {!isNew && !owner ? (
          <Button tone="out" full onPress={() => remove(editing)} style={{ borderColor: color.alert }}>
            Remove from shop
          </Button>
        ) : null}
      </View>
  );
}

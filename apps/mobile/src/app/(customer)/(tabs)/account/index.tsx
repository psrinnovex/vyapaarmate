import { useRef, useState, type ReactNode } from "react";
import { Pressable, View, type TextInput } from "react-native";
import { router, type Href } from "expo-router";
import Constants from "expo-constants";
import { phone as fmtPhone } from "@shared/sync/format";
import { Button, color, ErrorText, Field, Headline, haptic, Icon, IconButton, Muted, Otp, Screen, Sheet, Skeleton, Text, toast, type IconName, type OtpHandle } from "@/ui";
import { confirmEmailCode, requestEmailCode, useAccount, type Account } from "@/sync";
import { routes } from "@/routes";
import { signOutHere } from "@/screens/customer/account-actions";
import { emailPattern } from "@/screens/customer/account-data";
import { setProfile, useProfile } from "@/screens/customer/profile";

const ROWS: { label: string; sub?: string; icon: IconName; href: Href }[] = [
  { label: "My bookings", icon: "calendar", href: routes.customer.bookings },
  { label: "Saved shops", icon: "heart", href: routes.customer.saved },
  { label: "Privacy and consent", icon: "shield", href: routes.customer.privacy },
  { label: "Download my data", icon: "download", href: routes.customer.myData },
  { label: "Settings", sub: "Language, notifications", icon: "settings", href: routes.customer.settings },
  { label: "Help", icon: "chat", href: routes.customer.help },
  { label: "Privacy, in short", icon: "doc", href: routes.customer.legal },
];

/** The rows' line icons: one size, one 32 px column, in the label's colour. */
const RowIcon = ({ name, tint }: { name: IconName; tint?: string }) => (
  <View style={{ width: 32, alignItems: "center" }}>
    <Icon name={name} size={22} color={tint} />
  </View>
);

/** C24 Account (the Account tab): who is signed in, and the way to bookings, saved shops, privacy, data, settings, help, sign out and delete. */
export default function AccountTab() {
  const { loaded, account } = useAccount();
  const [busy, setBusy] = useState(false);
  return (
    <Screen pad={[52, 16, 0]}>
      {!loaded ? <Skeleton h={60} /> : account ? <Head account={account} /> : <Guest />}
      <View style={{ marginTop: 16 }}>
        {ROWS.map((row) => (
          <AccountRow key={row.label} label={row.label} sub={row.sub} left={<RowIcon name={row.icon} />} onPress={() => router.push(row.href)} />
        ))}
        {account && (
          <AccountRow
            label="Sign out"
            role="button"
            danger
            left={<RowIcon name="logout" tint={color.alert} />}
            onPress={async () => {
              if (busy) return;
              setBusy(true);
              await signOutHere();
              setBusy(false);
            }}
          />
        )}
        <AccountRow label="Delete my account" danger last left={<RowIcon name="trash" tint={color.alert} />} onPress={() => router.push(routes.customer.deleteAccount)} />
      </View>
      <Muted size={12} style={{ marginTop: 12 }}>
        VyapaarMate {Constants.expoConfig?.version ?? ""}. Run by PSHR INNOVEX PRIVATE LIMITED.
      </Muted>
    </Screen>
  );
}

function AccountRow({ label, sub, left, onPress, danger, last, role = "link" }: { label: string; sub?: string; left: ReactNode; onPress: () => void; danger?: boolean; last?: boolean; role?: "link" | "button" }) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole={role}
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: color.rule, backgroundColor: pressed ? color.counter : "transparent" })}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text lh={1.35} color={danger ? color.alert : undefined}>
          {label}
        </Text>
        {sub ? (
          <Text size={14} muted lh={1.35}>
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Guest() {
  return (
    <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
      <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: color.counter, alignItems: "center", justifyContent: "center" }}>
        <Icon name="user" size={26} />
      </View>
      <View style={{ flex: 1 }}>
        <Headline size={24}>You&apos;re not signed in</Headline>
        <Text size={14} muted style={{ marginTop: 4 }}>
          Sign in to keep orders from every shop in one place
        </Text>
      </View>
      <Button size="sm" onPress={() => router.push(routes.customer.signIn)}>
        Sign in
      </Button>
    </View>
  );
}

function Head({ account }: { account: Account }) {
  const { profile } = useProfile();
  const [editing, setEditing] = useState(false);
  const name = profile.name || account.name;
  const contact = [account.phone && fmtPhone(account.phone), account.email].filter(Boolean).join(", ");
  return (
    <>
      <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" }}>
          <Headline size={26} color={color.signal} lh={1.2}>
            {(name || account.email || "?")[0].toUpperCase()}
          </Headline>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Headline size={24} numberOfLines={1}>
            {name || "Add your name"}
          </Headline>
          <Text size={14} muted style={{ marginTop: 4 }}>
            {contact || "No phone yet"}
            {!account.phone ? (
              <Text weight={600} color={color.ink} onPress={() => router.push(routes.customer.addPhone)} accessibilityRole="link">
                {" "}
                Add phone
              </Text>
            ) : null}
          </Text>
        </View>
        <IconButton name="edit" label="Edit profile" onPress={() => setEditing(true)} />
      </View>
      <EditProfile open={editing} onClose={() => setEditing(false)} account={account} name={name} />
    </>
  );
}

/** Edit profile: the name (kept on this phone, as the website does) and the email (checked with a code). */
function EditProfile({ open, onClose, account, name: current }: { open: boolean; onClose: () => void; account: Account; name: string }) {
  const [name, setName] = useState(current);
  const [email, setEmail] = useState(account.email ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<{ otpId: string; email: string; devCode?: string } | null>(null);
  const emailRef = useRef<TextInput>(null);
  const otp = useRef<OtpHandle>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(current);
      setEmail(account.email ?? "");
      setError("");
      setCode(null);
    }
  }

  const done = () => {
    haptic.success();
    toast("Profile saved", { tone: "ok" });
    onClose();
  };

  const save = async () => {
    if (name.trim().length < 2) return setError("Add your name");
    const next = email.trim().toLowerCase();
    if (next && !emailPattern.test(next)) return setError("That doesn't look like an email address");
    setError("");
    setProfile({ name: name.trim() === account.name ? "" : name.trim() });
    if (!next || next === account.email) return done();
    setBusy(true);
    try {
      const sent = await requestEmailCode(next);
      setCode({ otpId: sent.otpId, email: next, devCode: sent.devCode });
    } catch (failure) {
      haptic.error();
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (value: string) => {
    if (!code || busy) return;
    setBusy(true);
    try {
      await confirmEmailCode(code.otpId, code.email, value);
      setBusy(false);
      done();
    } catch (failure) {
      haptic.error();
      setError(failure instanceof Error ? failure.message : "That code didn't work. Try again.");
      otp.current?.clear();
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label="Edit profile" title="Your profile">
      {code ? (
        <>
          <Text style={{ marginTop: 8 }}>
            We sent a 6-digit code to <Text weight={700}>{code.email}</Text>. Enter it to use this email.
          </Text>
          <Otp ref={otp} autoFocus error={Boolean(error)} onChange={() => error && setError("")} onComplete={(value) => void confirm(value)} style={{ marginTop: 16 }} />
          {code.devCode ? (
            <Text size={13} muted style={{ marginTop: 8 }}>
              Testing: your code is {code.devCode}
            </Text>
          ) : null}
          {error ? <ErrorText style={{ marginTop: 8 }}>{error}</ErrorText> : null}
          <Button tone="out" size="lg" full onPress={() => setCode(null)} style={{ marginTop: 16 }}>
            Back
          </Button>
        </>
      ) : (
        <>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" next={emailRef} style={{ marginTop: 16 }} />
          <Field
            ref={emailRef}
            label="Email (optional)"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={save}
            style={{ marginTop: 16 }}
          />
          {error ? <ErrorText style={{ marginTop: 8 }}>{error}</ErrorText> : null}
          <Muted size={14} style={{ marginTop: 12 }}>
            To change your phone number, sign in with the new number
          </Muted>
          <View style={{ gap: 8, marginTop: 16 }}>
            <Button size="lg" full busy={busy} onPress={save}>
              Save
            </Button>
            <Button tone="out" size="lg" full onPress={onClose}>
              Cancel
            </Button>
          </View>
        </>
      )}
    </Sheet>
  );
}

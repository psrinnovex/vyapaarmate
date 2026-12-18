import { useState } from "react";
import { View } from "react-native";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { date, time } from "@shared/sync/format";
import { Button, Chip, Clay, Panel, Reveal, Screen, Text, haptic, toast } from "@/ui";
import { useAccount } from "@/sync";
import { dataExport, dayMonth } from "@/screens/customer/account-data";
import { Bullets, PageHead, Section } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";
import { getProfile, setProfile, useProfile } from "@/screens/customer/profile";
import { saveJson } from "@/screens/customer/save-file";
import { istDay } from "@shared/sync/model";

/** C27 Download my data: a file with the profile, orders, consent choices and tickets, made on the phone and shared. */
export default function MyData() {
  const { account } = useAccount();
  const { world, orders } = useMyOrders();
  const { profile } = useProfile();
  const [busy, setBusy] = useState(false);

  const request = async () => {
    setBusy(true);
    const at = Date.now();
    const p = getProfile();
    const data = dataExport(world, { name: p.name || account?.name || "", phone: account?.phone ?? null, email: account?.email ?? null }, orders, p, at);
    try {
      await saveJson(`vyapaarmate-my-data-${istDay(at)}.json`, JSON.stringify(data, null, 2), "Your VyapaarMate data");
      setProfile((prev) => ({ requests: [{ at }, ...prev.requests].slice(0, 10) }));
      haptic.success();
      toast("Your data file is ready", { tone: "ok" });
    } catch {
      toast("The file couldn't be made. Try again.", { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      dock={
        <Button size="lg" full busy={busy} onPress={request} haptic="none">
          Request my data
        </Button>
      }
    >
      <PageHead title="Download my data" size={24} />
      <Clay name="package" size={72} style={{ marginTop: 8 }} />
      <Text style={{ marginTop: 12 }}>Get a copy of what VyapaarMate keeps about you:</Text>
      <Bullets style={{ marginTop: 8 }} items={["Your profile and sign-in history", "Orders, bookings and receipts from every shop", "Your consent choices and when you made them", "Support tickets"]} />
      <Panel style={{ padding: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          The file is made on this phone, ready to save or send
        </Text>
      </Panel>
      {profile.requests.length > 0 && (
        <>
          <Section style={{ marginTop: 20 }}>Requests</Section>
          <View style={{ marginTop: 8 }}>
            <LayoutAnimationConfig skipEntering>
              {profile.requests.map((r) => (
                <Reveal key={r.at}>
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text lh={1.35}>Requested {date(r.at)}</Text>
                      <Text size={14} muted lh={1.35}>
                        Downloaded {dayMonth(r.at)}, {time(r.at)}
                      </Text>
                    </View>
                    <Chip tone="ok">Done</Chip>
                  </View>
                </Reveal>
              ))}
            </LayoutAnimationConfig>
          </View>
        </>
      )}
    </Screen>
  );
}

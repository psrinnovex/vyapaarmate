import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Act, Arrive, Button, Card, Chip, color, haptic, Icon, LiveDot, Muted, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { listDevices, signOutDevice, SYNC_MODE, type SignedInDevice } from "@/sync";
import { routes } from "@/routes";
import { SettingRow, TitleHead } from "@/screens/business/forms";
import { useKeptAction } from "@/screens/business/settings/board";
import { deviceTitle, lastUsed } from "@/screens/business/settings/devices";

interface Device {
  id: string;
  title: string;
  sub: string;
  action: "Sign out" | "Unpair" | null;
}

const DEMO_DEVICES: Device[] = [
  { id: "phone", title: "Venkata's phone", sub: "Owner, Vijayawada, now", action: null },
  { id: "counter", title: "Counter screen", sub: "Chrome on Windows, PIN lock", action: "Sign out" },
  { id: "kitchen", title: "Kitchen tablet", sub: "Paired 2 Nov", action: "Unpair" },
  { id: "srinivas", title: "Srinivas's phone", sub: "Manager, today 9:02 am", action: "Sign out" },
];

const demo = SYNC_MODE === "demo";

/**
 * B48 Devices and printers. Real data: where this account is signed in (listDevices), with Sign out
 * for each other device and for all of them at once; there are no printers yet, so that part stays
 * hidden. The demo shows the website's sample devices and a simulated printer.
 */
export default function DevicesSettings() {
  return demo ? <DemoDevices /> : <RealDevices />;
}

function RealDevices() {
  const [devices, setDevices] = useState<SignedInDevice[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ask, setAsk] = useState<SignedInDevice | "others" | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    () =>
      listDevices()
        .then((list) => {
          setDevices(list);
          setNow(Date.now());
          setFailed(null);
        })
        .catch((error: Error) => setFailed(error.message || "That didn't load. Try again.")),
    []
  );
  useEffect(() => {
    void load();
  }, [load]);

  const others = devices?.filter((d) => !d.current) ?? [];
  const signOut = async () => {
    const target = ask;
    if (!target) return;
    setBusy(true);
    try {
      const count = await signOutDevice(target === "others" ? "others" : target.id);
      haptic.success();
      toast(target === "others" ? (count === 1 ? "1 device signed out" : `${count} devices signed out`) : `${deviceTitle(target)} signed out`, { tone: "ok" });
      setAsk(null);
      await load();
    } catch (error) {
      haptic.error();
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={load}>
      <TitleHead title="Devices" back={routes.business.more} />
      <Text weight={600} style={{ marginTop: 8 }}>
        Signed in
      </Text>
      <View style={{ marginTop: 4 }}>
        {!devices && !failed && [0, 1].map((i) => <Skeleton key={i} h={48} style={{ marginTop: 12 }} />)}
        {failed ? (
          <View style={{ paddingVertical: 12, gap: 8 }}>
            <Text>{failed}</Text>
            <Button tone="out" size="sm" icon="refresh" onPress={() => void load()}>
              Try again
            </Button>
          </View>
        ) : null}
        {devices?.map((d, i) => (
          <SettingRow
            key={d.id}
            title={deviceTitle(d)}
            bold={false}
            sub={lastUsed(d, now)}
            divider={i < devices.length - 1}
            right={
              d.current ? (
                <Chip tone="ok">This one</Chip>
              ) : (
                <Text>
                  <Act color={color.alert} onPress={() => setAsk(d)} accessibilityLabel={`Sign out ${deviceTitle(d)}, ${lastUsed(d, now)}`}>
                    Sign out
                  </Act>
                </Text>
              )
            }
          />
        ))}
      </View>
      {others.length > 0 && (
        <Button tone="out" size="sm" full style={{ marginTop: 12 }} onPress={() => setAsk("others")}>
          Sign out all other devices
        </Button>
      )}
      <Sheet open={!!ask} onClose={() => setAsk(null)} label="Sign out" title={ask === "others" ? "Sign out all other devices?" : ask ? `Sign out ${deviceTitle(ask)}?` : undefined}>
        <Text size={15}>
          {ask === "others"
            ? `${others.length === 1 ? "1 device goes" : `${others.length} devices go`} back to the sign-in screen. This phone stays signed in.`
            : "It goes back to the sign-in screen. Orders on it are safe; they stay on the counter."}
        </Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button tone="danger" size="lg" full busy={busy} haptic="none" onPress={() => void signOut()}>
            {ask === "others" ? "Sign out all" : "Sign out"}
          </Button>
          <Button tone="ghost" full onPress={() => setAsk(null)}>
            Keep it
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

function DemoDevices() {
  const [gone, setGone] = useKeptAction<string[]>("devicesGone", []);
  const [ask, setAsk] = useState<Device | null>(null);
  const [adding, setAdding] = useState(false);
  const [round, setRound] = useState(0);
  const list = DEMO_DEVICES.filter((d) => !gone.includes(d.id));

  return (
    <Screen pad={[48, 16, 0]}>
      <TitleHead title="Devices and printers" back={routes.business.more} />
      <Text weight={600} style={{ marginTop: 8 }}>
        Signed in
      </Text>
      <View style={{ marginTop: 4 }}>
        {list.map((d, i) => (
          <SettingRow
            key={d.id}
            title={d.title}
            bold={false}
            sub={d.sub}
            divider={i < list.length - 1}
            right={
              d.action ? (
                <Text>
                  <Act color={color.alert} onPress={() => setAsk(d)}>
                    {d.action}
                  </Act>
                </Text>
              ) : (
                <Chip tone="ok">This one</Chip>
              )
            }
          />
        ))}
      </View>
      <Text weight={600} style={{ marginTop: 16 }}>
        Receipt printer
      </Text>
      <Card style={{ padding: 16, marginTop: 8, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Icon name="print" size={24} />
        <View style={{ flex: 1 }}>
          <Text weight={600}>58 mm Bluetooth printer</Text>
          <Muted size={14}>Prints kitchen tickets on accept</Muted>
        </View>
        <Chip tone="ok">Ready</Chip>
      </Card>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Button tone="out" size="sm" full style={{ flex: 1 }} onPress={() => toast("Test slip sent to the 58 mm printer (demo)", { tone: "info" })}>
          Print a test
        </Button>
        <Button
          tone="out"
          size="sm"
          full
          style={{ flex: 1 }}
          onPress={() => {
            setRound((r) => r + 1);
            setAdding(true);
          }}
        >
          Add printer
        </Button>
      </View>

      <Sheet open={!!ask} onClose={() => setAsk(null)} label={ask ? `${ask.action} ${ask.title}` : "Sign out"} title={ask ? `${ask.action} ${ask.title}?` : undefined}>
        {ask && (
          <>
            <Text size={15}>{ask.action === "Unpair" ? "The tablet stops showing kitchen tickets until you pair it again with a new code." : "It goes back to the sign-in screen. Orders on it are safe; they stay on the counter."}</Text>
            <View style={{ gap: 8, marginTop: 16 }}>
              <Button
                tone="danger"
                size="lg"
                full
                onPress={() => {
                  const before = gone;
                  setGone([...gone, ask.id]);
                  setAsk(null);
                  toast(`${ask.title} ${ask.action === "Unpair" ? "unpaired" : "signed out"}`, { tone: "ok", action: { label: "Undo", onPress: () => setGone(before) } });
                }}
              >
                {ask.action ?? "Sign out"}
              </Button>
              <Button tone="ghost" full onPress={() => setAsk(null)}>
                Keep it
              </Button>
            </View>
          </>
        )}
      </Sheet>
      <AddPrinter key={round} open={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

/** The demo's printer pairing: a short search, then the printer to tap. */
function AddPrinter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [found, setFound] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setFound(true), 1600);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} label="Add a printer" title="Add a printer">
      {!found ? (
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }} accessibilityLiveRegion="polite">
          <LiveDot />
          <Muted style={{ flex: 1 }}>Looking for Bluetooth printers nearby. Turn the printer on.</Muted>
        </View>
      ) : (
        <Arrive from="fade">
          <Card
            role="button"
            onPress={() => {
              onClose();
              toast("Printer paired. A test slip is printing (demo).", { tone: "ok" });
            }}
            style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: "row", gap: 12, alignItems: "center" }}
          >
            <Icon name="bluetooth" size={22} />
            <View style={{ flex: 1 }}>
              <Text weight={600}>RPP02N 58 mm</Text>
              <Muted size={14}>Demo printer, 2 m away</Muted>
            </View>
            <Chip>Pair</Chip>
          </Card>
        </Arrive>
      )}
      <Button tone="ghost" full style={{ marginTop: 12 }} onPress={onClose}>
        Cancel
      </Button>
    </Sheet>
  );
}

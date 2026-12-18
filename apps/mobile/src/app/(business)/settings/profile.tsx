import { useRef, useState } from "react";
import { addressLine } from "@shared/geo";
import { Platform, Pressable, View, type TextInput } from "react-native";
import { Act, Button, color, Field, haptic, Icon, Muted, Panel, Photo, Screen, Sheet, Text, toast, UploadVeil } from "@/ui";
import { pickPhoto, SYNC_MODE, useBusinessId, useClient, usePhotoUpload, useSnapshot } from "@/sync";
import { PinCard } from "@/screens/business/pin";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { hoursText, rangesOf } from "@shared/hours";
import { transliterate } from "@shared/i18n/translit";
import { SettingRow, TitleHead } from "@/screens/business/forms";
import { LeaveGuard, useBoard, type Board } from "@/screens/business/settings/board";

const DEFAULTS = {
  name: "Sri Sai Tiffins",
  local: "శ్రీ సాయి టిఫిన్స్",
  address: "Shop 4, MG Road, Benz Circle, Vijayawada",
  photoFront: "",
  photoExtra: "",
  hoursWeek: "6:30 am to 11:30 am, 5:30 pm to 10:00 pm",
  hoursSun: "",
  holidays: ["2026-12-25"],
};

/**
 * B41 Shop profile: front photo and one more (uploaded as shop-cover and shop-photo), names,
 * address, hours and holidays. Saved with the Save link: the shop's own fields with shop.update,
 * the hours and holidays on this phone (as on the website).
 */
export default function ShopProfile() {
  const [tried, setTried] = useState(false);
  const addressRef = useRef<TextInput>(null);
  const shopId = useBusinessId();
  const script = useSnapshot().world.shops[shopId ?? ""]?.script ?? "te";
  const board = useBoard("B41", DEFAULTS, {
    sync: "profile",
    check: (v) => {
      setTried(true);
      const bad = CHECKS.name(String(v.name)) ?? CHECKS.address(String(v.address));
      if (bad) haptic.error();
      return !bad;
    },
  });
  const name = board.get<string>("name");
  const address = board.get<string>("address");

  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead
        title="Shop profile"
        back={routes.business.more}
        right={
          <Text size={16}>
            <Act
              weight={600}
              color={color.leaf}
              onPress={() => {
                if (board.dirty) board.save();
                else toast("Nothing to save yet", { tone: "info" });
              }}
            >
              Save
            </Act>
          </Text>
        }
      />
      <PhotoTiles board={board} />
      <Field
        label="Shop name"
        value={name}
        onChangeText={(v) => {
          board.set("name", v);
          // The name in the shop's language is always written from its name; the team checks the spelling.
          board.set("local", transliterate(v, script));
        }}
        autoComplete="organization"
        height={44}
        next={addressRef}
        error={tried ? CHECKS.name(name) : null}
        style={{ marginTop: 12 }}
      />
      <Field
        label="Name in your language"
        value={board.get<string>("local")}
        editable={false}
        post={<Icon name="lock" size={16} />}
        hint="Written from your shop name; the VyapaarMate team checks the spelling"
        height={44}
        style={{ marginTop: 12 }}
      />
      <Field
        ref={addressRef}
        label="Address"
        value={address}
        onChangeText={(v) => board.set("address", v)}
        autoComplete="street-address"
        returnKeyType="done"
        onSubmitEditing={() => board.dirty && board.save()}
        error={tried ? CHECKS.address(address) : null}
        style={{ marginTop: 12 }}
      />
      <Text weight={600} style={{ marginTop: 16, marginBottom: 8 }}>
        Where customers find you
      </Text>
      <ShopPin />
      <Text weight={600} style={{ marginTop: 16 }}>
        Hours
      </Text>
      <View style={{ marginTop: 4 }}>
        <HoursRow board={board} name="hoursWeek" label="Usual hours" />
        <HoursRow board={board} name="hoursSun" label="Sunday" editable={false} />
        <HolidaysRow board={board} />
      </View>
      <LeaveGuard board={board} />
    </Screen>
  );
}

/** Front of shop and one more photo: tap to take or choose one; it shows at once and saves with the page. */
function PhotoTiles({ board }: { board: Board }) {
  const shopId = useBusinessId();
  const front = usePhotoUpload("shop-cover", shopId);
  const extra = usePhotoUpload("shop-photo", shopId);
  const [slot, setSlot] = useState<"photoFront" | "photoExtra" | null>(null);

  const take = async (which: "photoFront" | "photoExtra", source: "camera" | "library") => {
    if (slot) {
      setSlot(null);
      await new Promise((resolve) => setTimeout(resolve, 350)); // the sheet closes first
    }
    if (SYNC_MODE === "remote") {
      const ref = await (which === "photoFront" ? front : extra).pick(source);
      if (ref) board.set(which, ref);
      return;
    }
    try {
      const file = await pickPhoto(source);
      if (file) board.set(which, file.uri);
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    }
  };

  const tile = (which: "photoFront" | "photoExtra", label: string, icon: "image" | "plus") => {
    const up = which === "photoFront" ? front : extra;
    const value = board.get<string>(which);
    const shown = up.state.status === "uploading" || up.state.status === "failed" ? up.state.preview : value;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `Change ${label.toLowerCase()} photo` : label}
        onPress={() => {
          haptic.select();
          if (Platform.OS === "web") void take(which, "library");
          else setSlot(which);
        }}
        style={{ flex: 1 }}
      >
        <Panel style={{ height: 88, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, overflow: "hidden" }}>
          {shown ? (
            <Photo value={shown} alt="" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          ) : (
            <>
              <Icon name={icon} size={20} />
              <Text size={13} weight={600}>
                {label}
              </Text>
            </>
          )}
          <UploadVeil state={up.state} onRetry={() => void up.retry().then((ref) => ref && board.set(which, ref))} />
        </Panel>
      </Pressable>
    );
  };

  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      {tile("photoFront", "Front of shop", "image")}
      {tile("photoExtra", "Add photo", "plus")}
      <Sheet open={!!slot} onClose={() => setSlot(null)} label="Add a photo" title={slot === "photoFront" ? "Front of shop" : "Add photo"}>
        <View style={{ gap: 8 }}>
          <Button tone="out" full icon="image" onPress={() => slot && void take(slot, "camera")}>
            Take a photo
          </Button>
          <Button tone="out" full icon="upload" onPress={() => slot && void take(slot, "library")}>
            Choose a photo
          </Button>
          {slot && board.get<string>(slot) ? (
            <Button
              tone="ghost"
              full
              icon="trash"
              onPress={() => {
                board.set(slot, "");
                setSlot(null);
              }}
            >
              Remove photo
            </Button>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

/** Opening hours: shown from the page's answers, edited in a sheet, saved with the page (on the shop). */
function HoursRow({ board, name, label, editable = true }: { board: Board; name: string; label: string; editable?: boolean }) {
  const value = board.get<string>(name);
  const [open, setOpen] = useState(false);
  const [morning, setMorning] = useState("");
  const [evening, setEvening] = useState("");
  const [tried, setTried] = useState(false);
  const eveningRef = useRef<TextInput>(null);
  // Saved the way customers' screens read them ("6:30 am to 11:30 am"), whatever the spelling typed
  const ranges = rangesOf(evening.trim() ? `${morning}, ${evening}` : morning);
  const problem = ranges.length < (evening.trim() ? 2 : 1) || ranges.some(([a, b]) => b <= a) ? "Write the times like 6:30 am to 11:30 am" : null;
  const done = () => {
    setTried(true);
    if (problem) return haptic.error();
    board.set(name, hoursText(ranges));
    setOpen(false);
  };
  return (
    <>
      <SettingRow
        title={label}
        bold={false}
        sub={value || (name === "hoursSun" ? "Same as usual hours" : "Not set yet")}
        right={
          editable ? (
            <Text>
              <Act
                onPress={() => {
                  const [m, e] = value.split(", ");
                  setMorning(m ?? "");
                  setEvening(e ?? "");
                  setTried(false);
                  setOpen(true);
                }}
              >
                Edit
              </Act>
            </Text>
          ) : undefined
        }
      />
      <Sheet open={open} onClose={() => setOpen(false)} label={`${label} hours`} title={label}>
        <View style={{ gap: 12 }}>
          <Field label="Open" value={morning} onChangeText={setMorning} placeholder="6:30 am to 11:30 am" next={eveningRef} error={tried ? problem : null} />
          <Field ref={eveningRef} label="Open again (optional)" value={evening} onChangeText={setEvening} placeholder="5:30 pm to 10:00 pm" returnKeyType="done" onSubmitEditing={done} />
          <Button size="lg" full onPress={done}>
            Done
          </Button>
        </View>
      </Sheet>
    </>
  );
}

const shortDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const dayLabel = (day: string) => shortDate.format(new Date(`${day}T12:00:00+05:30`));

/** The next 60 days, for picking a holiday (no date picker in the kit yet). */
function nextDays(count = 60) {
  const out: string[] = [];
  const start = Date.now();
  for (let i = 1; i <= count; i++) out.push(new Date(start + i * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  return out;
}

/** Holidays: add a closed day; remove one by tapping it. */
function HolidaysRow({ board }: { board: Board }) {
  const list = board.get<string[]>("holidays") ?? [];
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingRow
        title="Holidays"
        bold={false}
        divider={false}
        sub={
          <Muted size={14} lh={1.45}>
            {list.length ? (
              <>
                Closed{" "}
                {list.map((d, i) => (
                  <Text key={d}>
                    {i > 0 && ", "}
                    <Act weight={400} underline={false} accessibilityLabel={`Remove ${dayLabel(d)}`} onPress={() => board.set("holidays", list.filter((x) => x !== d))}>
                      {dayLabel(d)}
                    </Act>
                  </Text>
                ))}
              </>
            ) : (
              "None planned"
            )}
          </Muted>
        }
        right={
          <Text>
            <Act onPress={() => setOpen(true)}>Add</Act>
          </Text>
        }
      />
      <Sheet open={open} onClose={() => setOpen(false)} label="Add a holiday" title="Add a holiday">
        <Muted size={14}>Customers can&apos;t order for that day; your page says Closed</Muted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {nextDays().map((day) => {
            const on = list.includes(day);
            return (
              <Button
                key={day}
                tone={on ? "ink" : "out"}
                size="sm"
                onPress={() => {
                  board.set("holidays", on ? list.filter((x) => x !== day) : [...list, day].sort());
                  if (!on) setOpen(false);
                }}
              >
                {dayLabel(day)}
              </Button>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

/** The pin and reach, saved at once with shop.update (docs/reach.md). */
function ShopPin() {
  const shopId = useBusinessId();
  const shop = useSnapshot().world.shops[shopId ?? ""];
  const client = useClient();
  if (!shop) return null;
  const save = (patch: { geo?: { lat: number; lng: number }; reachKm?: number }, done: string) => {
    const r = client.mutate("shop.update", { shopId: shop.id, patch });
    if (r.ok) toast(done, { tone: "ok" });
    else {
      haptic.error();
      toast(r.error, { tone: "bad", ms: 5000 });
    }
  };
  return <PinCard pin={shop.geo} reach={shop.reachKm} address={addressLine(shop.address, shop.city)} onPin={(geo, place) => save({ geo }, place ? `Pin saved near ${place.name}` : "Pin saved")} onReach={(reachKm) => save({ reachKm }, `Reach ${reachKm} km`)} />;
}

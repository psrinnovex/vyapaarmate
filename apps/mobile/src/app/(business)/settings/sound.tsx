import { useState } from "react";
import { View } from "react-native";
import { Act, Button, Muted, Screen, Sheet, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { ChipChoice, ChoiceCards, SettingRow, SwitchRow, TitleHead } from "@/screens/business/forms";
import { canSpeak, chime, soundNote, speak } from "@/screens/business/sound";
import { LeaveGuard, SaveBar, useBoard, useShop, type Board } from "@/screens/business/settings/board";

const DEFAULTS = { ring: "bell", owner: true, manager: true, counterScreen: true, backupWhatsappIfNot: true, soundLang: "Telugu" };
const SPOKEN: Record<string, { text: string; lang: string }> = {
  Telugu: { text: "రెండు వందల నలభై రూపాయలు అందాయి", lang: "te-IN" },
  Hindi: { text: "दो सौ चालीस रुपये मिले", lang: "hi-IN" },
  Kannada: { text: "ಇನ್ನೂರ ನಲವತ್ತು ರೂಪಾಯಿ ಬಂದಿದೆ", lang: "kn-IN" },
  English: { text: "Two hundred and forty rupees received", lang: "en-IN" },
};

/** B49 Sound and alerts: the new order ring, who gets rung, and the soundbox. Kept on this phone, as on the website. */
export default function SoundSettings() {
  const board = useBoard("B49", DEFAULTS);
  const shop = useShop();
  const sw = (name: string) => ({ on: board.get<boolean>(name), onChange: (on: boolean) => board.set(name, on) });
  return (
    <Screen pad={[48, 16, 0]} dock={board.dirty ? <SaveBar board={board} /> : undefined}>
      <TitleHead title="Sound and alerts" back={routes.business.more} />
      <Text weight={600} style={{ marginTop: 8 }}>
        New order ring
      </Text>
      <ChoiceCards
        label="New order ring"
        value={board.get<string>("ring")}
        first={8}
        onPick={(v) => board.set("ring", v)}
        options={[
          { value: "bell", title: "Counter bell, loud", sub: "Repeats until someone looks" },
          { value: "chime", title: "Short chime", sub: "Once, then the order waits on screen" },
        ]}
      />
      <Button
        tone="out"
        size="sm"
        icon="speaker"
        style={{ marginTop: 12 }}
        onPress={() => {
          chime("order");
          toast(board.get("ring") === "bell" ? "Counter bell, loud" : "Short chime", { tone: "info" });
        }}
      >
        Play it
      </Button>
      <Text weight={600} style={{ marginTop: 16 }}>
        Who gets rung
      </Text>
      <SwitchRow title="Owner" sub={shop?.owner.split(" ")[0] ?? "Venkata"} {...sw("owner")} />
      <SwitchRow title="Manager" sub="Srinivas" {...sw("manager")} />
      <SwitchRow title="Counter screen" divider={false} {...sw("counterScreen")} />
      <Text weight={600} style={{ marginTop: 16 }}>
        Soundbox
      </Text>
      <Soundbox board={board} />
      <SwitchRow title="Backup WhatsApp if not seen in 2 minutes" divider={false} {...sw("backupWhatsappIfNot")} />
      <LeaveGuard board={board} />
    </Screen>
  );
}

/** Read payments aloud: the language, and a spoken test of "₹240 received". */
function Soundbox({ board }: { board: Board }) {
  const [open, setOpen] = useState(false);
  const lang = board.get<string>("soundLang");
  const test = async () => {
    const said = SPOKEN[lang] ?? SPOKEN.English;
    if (canSpeak && speak(said.text, said.lang)) return toast(`"₹240 received", in ${lang}`, { tone: "info" });
    // Phones have no speech engine in the app yet: the soundbox rings a notification instead.
    if (await soundNote("₹240 received", `In ${lang} on the soundbox`)) return;
    chime("paid");
    toast(`"₹240 received", in ${lang}`, { tone: "info" });
  };
  return (
    <>
      <SettingRow
        title="Read payments aloud"
        sub={`${lang}, only Cashfree-confirmed payments`}
        right={
          <Text>
            <Act onPress={() => setOpen(true)}>Open</Act>
          </Text>
        }
      />
      <Sheet open={open} onClose={() => setOpen(false)} label="Read payments aloud" title="Read payments aloud">
        <View style={{ gap: 12 }}>
          <ChipChoice label="Language" value={lang} options={["Telugu", "Hindi", "Kannada", "English"]} onPick={(v) => board.set("soundLang", v)} hint="Only Cashfree-confirmed payments are read out" />
          <Button tone="out" full icon="speaker" onPress={() => void test()}>
            Hear a test
          </Button>
          {!canSpeak ? <Muted size={13}>On phones the test rings like a payment; spoken amounts come with the next update</Muted> : null}
          <Button size="lg" full onPress={() => setOpen(false)}>
            Done
          </Button>
        </View>
      </Sheet>
    </>
  );
}

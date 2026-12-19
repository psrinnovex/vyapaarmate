import { color, font, Muted, Screen, Text } from "@/ui";
import { routes } from "@/routes";
import { ChoiceCards, Note, TitleHead } from "@/screens/business/forms";
import { LeaveGuard, SaveBar, useBoard } from "@/screens/business/settings/board";

const DEFAULTS = { language: "te" };
const sign = (text: string, family: string) => (
  <Text size={18} color={color.ink} style={{ fontFamily: family }}>
    {text}
  </Text>
);

/** B52 Language for this phone's buttons and alerts. Each staff member picks their own; kept on this phone. */
export default function LanguageSettings() {
  const board = useBoard("B52", DEFAULTS);
  return (
    <Screen pad={[48, 16, 0]} dock={board.dirty ? <SaveBar board={board} /> : undefined}>
      <TitleHead title="Language" back={routes.business.more} />
      <Muted size={14} style={{ marginTop: 2 }}>
        For this phone&apos;s buttons and alerts. Each staff member picks their own.
      </Muted>
      <ChoiceCards
        label="Language for this phone"
        value={board.get<string>("language")}
        onPick={(v) => board.set("language", v)}
        options={[
          { value: "en", title: <Text weight={600}>English</Text> },
          { value: "te", title: sign("తెలుగు", font.te), sub: "Telugu" },
          { value: "kn", title: sign("ಕನ್ನಡ", font.kn), sub: "Kannada" },
          { value: "hi", title: sign("हिन्दी", font.hi), sub: "Hindi" },
        ]}
      />
      <Note style={{ marginTop: 16 }}>Customer messages use the language each customer chose. Your menu stays as you wrote it.</Note>
      <LeaveGuard board={board} />
    </Screen>
  );
}

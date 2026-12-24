import { View } from "react-native";
import { Image } from "expo-image";
import { festivalDay, iconPath, themeName, type ReadyArt } from "@shared/festivals";
import { Button, color, haptic, Panel, Row, Text, toast } from "@/ui";
import { API_URL, useClock, VARIANT } from "@/sync";
import { CHANGES_ON_LEAVING, useHomeIcon, useHomeIconChange } from "@/sync/home-icon";

const LEAVE = "Your home screen changes when you leave the app";

/** On the app's first tab: asks whether to show the festival's icon on this phone's home screen. */
export function HomeIconOffer() {
  const icon = useHomeIcon(useClock(60_000));
  useHomeIconChange(icon.want, icon.current);
  const { offer } = icon;
  // An iPhone changes its icon only when the person taps, back to the everyday one too.
  if (!offer) return icon.goBack && !CHANGES_ON_LEAVING ? <Ask text={`${themeName(icon.current as ReadyArt)} is over. Put the everyday icon back on your home screen?`} yes="Put it back" onYes={icon.everyday} /> : null;
  return (
    <Ask
      picture={`${API_URL}${iconPath(VARIANT, offer.icons[VARIANT])}`}
      text={`Show the ${offer.name} icon on your home screen until ${festivalDay(offer.until - 86_400_000)}?`}
      yes="Use it"
      onYes={() => {
        icon.take(offer);
        if (CHANGES_ON_LEAVING) toast(LEAVE, { tone: "ok" });
      }}
      onNo={() => icon.refuse(offer)}
    />
  );
}

function Ask({ picture, text, yes, onYes, onNo }: { picture?: string; text: string; yes: string; onYes: () => void; onNo?: () => void }) {
  return (
    <Panel style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        {picture && <Image source={{ uri: picture }} style={{ width: 48, height: 48, borderRadius: 11, backgroundColor: color.rule }} accessible={false} />}
        <Text size={14} lh={1.45} style={{ flex: 1 }}>
          {text}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          size="sm"
          tone="ink"
          haptic="none"
          onPress={() => {
            haptic.success();
            onYes();
          }}
        >
          {yes}
        </Button>
        {onNo && (
          <Button size="sm" tone="ghost" onPress={onNo}>
            Not now
          </Button>
        )}
      </View>
    </Panel>
  );
}

/** In settings while a festival's icon is on the home screen: puts the everyday one back. */
export function HomeIconRow() {
  const icon = useHomeIcon(useClock(60_000));
  useHomeIconChange(icon.want, icon.current);
  const shown = icon.want || icon.current;
  if (!shown) return null;
  const leaving = CHANGES_ON_LEAVING && icon.want !== icon.current;
  return (
    <Row
      title={<Text lh={1.35}>Icon on your home screen</Text>}
      sub={icon.want ? `${themeName(icon.want as ReadyArt)}${leaving ? ", when you leave the app" : ""}` : "Everyday, when you leave the app"}
      right={
        icon.want ? (
          <Button size="sm" tone="out" onPress={icon.everyday}>
            Everyday icon
          </Button>
        ) : undefined
      }
      pad={12}
      divider={false}
    />
  );
}

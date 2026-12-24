import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { festivalFor, festivalTitle } from "@shared/festivals";
import { festivalPrep, withHoliday, type FestivalPrep } from "@shared/festival-prep";
import { istStart } from "@shared/platform";
import { plural } from "@shared/sync/format";
import type { Shop, World } from "@shared/sync/model";
import { Button, Chip, haptic, Muted, Panel, Row, Sheet, Text, toast } from "@/ui";
import { prefs, SYNC_MODE, useAccount, useClient, usePlatform } from "@/sync";
import { routes } from "@/routes";
import { FestivalScene } from "@/screens/festival-scene";

const HIDDEN = "festival.hidden";

const openLine = (prep: FestivalPrep, day: string) => {
  if (prep.closed === "sunday") return `Closed ${day}, as on every Sunday`;
  return prep.closed ? `Closed ${day}, customers can't order` : `Open ${day}, ${prep.hours.replace(/ (am|pm)/g, "\u00a0$1")}`;
};

/**
 * A festival the VyapaarMate team planned, on the owner's counter some days before it, as on the
 * website: whether the shop is open that day, an offer for it and a WhatsApp message about it.
 */
export function FestivalPlan({ world, shop, now }: { world: World; shop: Shop; now: number }) {
  const festival = festivalFor("business", now, usePlatform());
  const client = useClient();
  const { account } = useAccount();
  // Undefined until the phone answers, so a hidden one never shows for a moment.
  const [hidden, setHidden] = useState<string | null>();
  const [open, setOpen] = useState(false);
  useEffect(() => void prefs.get(HIDDEN).then(setHidden), []);
  // Hours, offers and messages are the owner's to change.
  const owner = SYNC_MODE === "demo" || account?.role === "owner";
  if (!festival?.businesses || !owner || hidden === undefined || hidden === festival.id) return null;
  const prep = festivalPrep(world, shop, festival, now);
  const title = festivalTitle(festival, now);
  const day = festival.day === istStart(now) ? "today" : "that day";
  const hours = openLine(prep, day);
  // The owner's own shop on the street: its shutter comes down when they close that day.
  const scene = { art: festival.art, title, text: hours, shops: [{ id: shop.id, name: shop.name, kind: shop.kind, closed: Boolean(prep.closed) }] };

  const mark = (shut: boolean) => {
    // The engine shows why as a toast when it can't.
    if (!client.mutate("shop.update", { shopId: shop.id, patch: { holidays: withHoliday(shop, festival, shut) } }).ok) return;
    haptic.success();
    toast(shut ? `Closed on ${festival.name}, customers see it now` : `Open on ${festival.name}, customers see it now`, { tone: "ok" });
  };
  const go = (to: Href) => {
    setOpen(false);
    router.push(to);
  };
  const link = (label: string, to: Href, tone: "out" | "ghost" = "out") => (
    <Button size="sm" tone={tone} onPress={() => go(to)}>
      {label}
    </Button>
  );
  const row = (name: string, line: string, right: ReactNode) => (
    <Row
      title={
        <Text size={15} weight={600}>
          {name}
        </Text>
      }
      sub={
        <Muted size={14} lh={1.45}>
          {line}
        </Muted>
      }
      right={right}
      pad={12}
    />
  );

  return (
    <>
      <Panel style={{ marginTop: 12, padding: 0, overflow: "hidden" }}>
        <FestivalScene strip {...scene}>
          <Button size="sm" tone="ink" onPress={() => setOpen(true)} style={{ alignSelf: "flex-start", marginTop: 12 }}>
            Get ready
          </Button>
        </FestivalScene>
      </Panel>
      <Sheet open={open} onClose={() => setOpen(false)} label={title}>
        <View style={{ borderRadius: 14, overflow: "hidden", marginBottom: 8 }}>
          <FestivalScene strip {...scene} />
        </View>
        <Muted size={15} lh={1.5} style={{ marginTop: 6, marginBottom: 8 }}>
          {festival.businesses.text}
        </Muted>
        {row(
          "Your hours",
          hours,
          prep.closed === "sunday" ? (
            link("Change", routes.business.settings.profile)
          ) : (
            <Button size="sm" tone="out" haptic="none" onPress={() => mark(!prep.closed)}>
              {`${prep.closed ? "Open" : "Close"} ${day}`}
            </Button>
          ),
        )}
        {prep.offer !== null
          ? row("An offer", prep.offer ? `${prep.offer} is on for the day` : "A code customers type at checkout, on until the day", prep.offer ? <Chip tone="ok">Done</Chip> : link("Make an offer", routes.business.offerFor(festival.id)))
          : shop.kind !== "clinic" && row("An offer", "Offer codes come with Growth and Pro", link("See plans", routes.business.settings.plan, "ghost"))}
        {prep.message &&
          row(
            "A WhatsApp message",
            prep.message.agreed ? `${plural(prep.message.agreed, "customer")} agreed to get your offers` : "No customer has agreed to get your offers yet",
            prep.message.done ? <Chip tone="ok">{prep.message.done === "sent" ? "Sent" : "Planned"}</Chip> : prep.message.agreed ? link("Write it", routes.business.campaignFor(festival.id)) : null,
          )}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          <Button
            tone="ghost"
            style={{ flex: 1 }}
            onPress={() => {
              setOpen(false);
              setHidden(festival.id);
              void prefs.set(HIDDEN, festival.id);
            }}
          >
            Hide from counter
          </Button>
          <Button style={{ flex: 1 }} onPress={() => setOpen(false)}>
            Done
          </Button>
        </View>
      </Sheet>
    </>
  );
}

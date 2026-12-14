import { useMemo, useState } from "react";
import { View } from "react-native";
import { Act, Button, Chip, color, haptic, Muted, Panel, Screen, Sheet, Skeleton, Text, Tick, toast } from "@/ui";
import { useClient } from "@/sync";
import { routes } from "@/routes";
import { awayRegulars, backMessage, bestOffer, MESSAGE_PAISE } from "@/screens/mitra/engine";
import { MitraHead, useMitraData } from "@/screens/mitra/parts";
import { inr } from "@shared/sync/format";
import { listWords, plural } from "@/screens/mitra/words";

const SHOWN = 4;

/**
 * AI5 Bring regulars back: customers who agreed to offers and haven't come for a week. The owner
 * ticks who gets a note; each gets their own name and usual order; nothing is sent until Approve,
 * then each goes as a WhatsApp reminder (message.remind, the same as the campaign screens).
 */
export default function MitraRegulars() {
  const { shopId, world, ready, scope, now } = useMitraData();
  const client = useClient();
  const away = useMemo(() => (scope ? awayRegulars(scope) : { agreed: [], others: 0, reminded: 0 }), [scope]);
  const offer = shopId ? bestOffer(world, shopId, now) : null;
  const [picked, setPicked] = useState<string[] | null>(null);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const list = away.agreed.filter((r) => !sent.includes(r.customer.id));
  const chosen = picked ?? list.map((r) => r.customer.id);
  const tickedRows = list.filter((r) => chosen.includes(r.customer.id));
  const n = tickedRows.length;
  const first = tickedRows[0];
  const shown = all ? list : list.slice(0, SHOWN);

  const approve = () => {
    if (!shopId) return;
    setAsking(false);
    let ok = 0;
    const done: string[] = [];
    for (const r of tickedRows) {
      if (client.mutate("message.remind", { shopId, customerId: r.customer.id, text: backMessage(r, offer) }).ok) {
        ok += 1;
        done.push(r.customer.id);
      }
    }
    if (!ok) return; // The engine says why.
    haptic.success();
    setSent((s) => [...s, ...done]);
    setPicked(null);
    toast(`Sent to ${plural(ok, "regular")}. You'll see who came back in next week's report.`, { tone: "ok", ms: 5000 });
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        list.length ? (
          <>
            <Button size="lg" full disabled={!n} onPress={() => setAsking(true)} testID="send">
              {n ? `Send to ${n}, about ${inr(n * MESSAGE_PAISE)} + GST` : "Tick who should get it"}
            </Button>
            <Muted size={12} center>
              Billed by Meta. You&apos;ll see who came back in next week&apos;s report.
            </Muted>
          </>
        ) : undefined
      }
    >
      <MitraHead title="Bring regulars back" backTo={routes.business.mitra.week as string} right={<Chip>Pro</Chip>} />
      <Muted size={14} lh={1.45} style={{ marginTop: 4 }}>
        Only customers who agreed to offers from your shop.
        {away.others ? ` ${plural(away.others, "other")} haven't, so Mitra doesn't suggest messaging them.` : ""}
        {away.reminded ? ` ${plural(away.reminded, "regular")} got a note from you this week.` : ""}
      </Muted>
      {!ready ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          <Skeleton h={56} />
          <Skeleton h={56} />
          <Skeleton h={56} />
        </View>
      ) : !list.length ? (
        <Text style={{ marginTop: 16 }} lh={1.5}>
          {sent.length || away.reminded ? "Everyone else who agreed to offers came in during the last week." : "Everyone who agreed to offers came in during the last week. Nobody to bring back right now."}
        </Text>
      ) : (
        <>
          <View style={{ marginTop: 8 }} accessibilityRole="list" accessibilityLabel="Regulars to message">
            {shown.map((r, i) => {
              const on = chosen.includes(r.customer.id);
              return (
                <Tick
                  key={r.customer.id}
                  on={on}
                  onChange={(v) => setPicked(v ? [...chosen, r.customer.id] : chosen.filter((id) => id !== r.customer.id))}
                  style={{ alignItems: "center", paddingVertical: 12, borderBottomWidth: i < shown.length - 1 ? 1 : 0, borderBottomColor: color.rule }}
                >
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                    <View style={{ flex: 1 }}>
                      <Text size={15} weight={600} lh={1.35}>
                        {r.customer.name}
                      </Text>
                      <Muted size={13} lh={1.4}>
                        {r.sub}
                      </Muted>
                    </View>
                    <Chip tone={r.chance === "low" ? "wait" : "new"}>{r.chance === "low" ? "Low chance alone" : "May come back"}</Chip>
                  </View>
                </Tick>
              );
            })}
          </View>
          {list.length > SHOWN && !all ? (
            <Text size={13} muted style={{ marginTop: 8 }}>
              <Act onPress={() => setAll(true)} color={color.smoke}>
                And {list.length - SHOWN} more
              </Act>
            </Text>
          ) : null}
          <View style={{ backgroundColor: "#ECE5DD", borderRadius: 14, padding: 12, marginTop: 12 }}>
            <View style={{ backgroundColor: color.paper, borderTopLeftRadius: 4, borderTopRightRadius: 10, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
              <Text size={14} lh={1.45}>
                {backMessage(first ?? list[0], offer)}
              </Text>
              <Muted size={11} style={{ marginTop: 4 }}>
                Reply STOP to stop offers
              </Muted>
            </View>
          </View>
        </>
      )}

      <Sheet open={asking} onClose={() => setAsking(false)} label="Approve message" title={`Send this to ${plural(n, "regular")}?`}>
        <Muted size={14} lh={1.45} style={{ marginTop: 4 }}>
          Each gets their own name and usual order. Nothing is sent until you approve.
        </Muted>
        <Panel style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12 }}>
          <Text size={15} lh={1.45}>
            {backMessage(first, offer)}
          </Text>
        </Panel>
        <Text size={14} lh={1.45} style={{ marginTop: 12 }}>
          To: {listWords(tickedRows.map((r) => r.customer.name))}
        </Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button size="lg" full haptic="none" onPress={approve} testID="approve">
            Approve and send
          </Button>
          <Button full tone="ghost" onPress={() => setAsking(false)}>
            Not now
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

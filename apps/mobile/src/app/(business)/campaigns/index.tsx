import { useState } from "react";
import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { arrive, Button, Card, Chip, CountUp, Headline, haptic, Muted, Panel, Screen, Sheet, Text, toast, useReduceMotion, type ChipTone } from "@/ui";
import { refresh, SYNC_MODE, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Stat, TitleBar } from "@/screens/business/parts";
import { audiences, shopRows } from "@/screens/business/ops";
import { DEMO_CAMPAIGNS, setOps, useOps, type Campaign } from "@/screens/business/ops-store";

const demo = SYNC_MODE === "demo";

const STATUS: Record<Campaign["status"], { tone: ChipTone; text: (c: Campaign) => string }> = {
  scheduled: { tone: "new", text: () => "Scheduled" },
  sent: { tone: "ok", text: () => "Sent" },
  back: { tone: "ok", text: (c) => `Sent, ${c.back} came back` },
  meta: { tone: "wait", text: () => "Waiting for Meta approval" },
};

/**
 * B34 WhatsApp campaigns (phone layout): how many customers agreed to offers, what Meta charged,
 * and each campaign's state. Scheduling stays on this phone, as on the website; "Send now"
 * messages go out through message.remind.
 */
export default function Campaigns() {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(60_000);
  const reduce = useReduceMotion();
  const [open, setOpen] = useState<Campaign | null>(null);
  const list = ops.campaigns ?? (demo ? DEMO_CAMPAIGNS : []);
  const a = audiences(shopId ? shopRows(world, shopId).customers : [], now);
  const monthOf = (t: number) => new Date(t + 330 * 60_000).toISOString().slice(0, 7);
  const month = monthOf(now);
  const spent = list.filter((c) => c.at && monthOf(c.at) === month && c.status !== "scheduled").reduce((s, c) => s + (c.costPaise ?? 0), 0) + (demo ? 12_868 : 0);

  const cancel = (c: Campaign) => {
    if (!shopId) return;
    const before = list;
    setOps(shopId, () => ({ campaigns: before.filter((x) => x.id !== c.id) }));
    setOpen(null);
    haptic.success();
    toast(`${c.name} cancelled. Nothing was sent.`, { tone: "ok", action: { label: "Undo", onPress: () => setOps(shopId, () => ({ campaigns: before })) } });
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <Button size="lg" tone="ink" icon="plus" full onPress={() => router.push(routes.business.campaignNew)}>
          New campaign
        </Button>
      }
    >
      <TitleBar title="WhatsApp campaigns" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <Stat label="Agreed to offers" sub={`of ${a.total} customers`} style={{ flexBasis: "47%", flexGrow: 1 }}>
          <CountUp to={a.everyone.length} size={28} lh={1.1} />
        </Stat>
        <Stat label="Stopped offers" sub="never messaged again" style={{ flexBasis: "47%", flexGrow: 1 }}>
          <CountUp to={a.stopped} size={28} lh={1.1} />
        </Stat>
        <Stat label="Spent with Meta this month" sub="billed by Meta, not us" style={{ flexBasis: "100%" }}>
          <CountUp to={spent / 100} format={(n) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} size={28} lh={1.1} />
        </Stat>
      </View>
      <LayoutAnimationConfig skipEntering>
        <View style={{ marginTop: 8 }}>
          {list.map((c) => (
            <Animated.View key={c.id} entering={reduce ? undefined : arrive.fromTop} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
              <Card onPress={() => setOpen(c)} role="button" accessibilityLabel={`${c.name}, ${STATUS[c.status].text(c)}`} style={{ padding: 16, marginTop: 8 }}>
                <Text weight={700}>{c.name}</Text>
                <Muted size={14}>
                  {c.count ? `${c.count}${c.to ? ` ${c.to}` : ""}` : "No one yet"}, {c.when}
                </Muted>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
                  <Text size={14}>{c.cost}</Text>
                  <Chip tone={STATUS[c.status].tone}>{STATUS[c.status].text(c)}</Chip>
                </View>
              </Card>
            </Animated.View>
          ))}
          {!list.length && <Muted style={{ marginTop: 12 }}>No campaigns yet. Send an offer to the customers who agreed to hear from you.</Muted>}
        </View>
      </LayoutAnimationConfig>
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Messages go from your own WhatsApp Business number. Meta charges about ₹0.86 for each offer message plus GST. Order updates cost about ₹0.12.
        </Text>
      </Panel>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.name ?? "Campaign"}>
        {open && (
          <View>
            <Headline size={24}>{open.name}</Headline>
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <Chip tone={STATUS[open.status].tone}>{STATUS[open.status].text(open)}</Chip>
            </View>
            <Text size={15} style={{ marginTop: 12 }}>
              {open.status === "meta"
                ? "Meta is checking the template. You can send it once it's approved, usually within a day."
                : open.status === "scheduled"
                  ? `Goes to ${open.count} customers ${open.when === "Now" ? "now" : `on ${open.when}`}. ${open.cost}.`
                  : `Went to ${open.count} customers on ${open.when}. ${open.cost}.`}
            </Text>
            <View style={{ gap: 8, marginTop: 16 }}>
              {open.status === "scheduled" && (
                <Button size="md" full tone="danger" haptic="warning" onPress={() => cancel(open)}>
                  Cancel this campaign
                </Button>
              )}
              <Button size="md" full tone="ghost" onPress={() => setOpen(null)}>
                Close
              </Button>
            </View>
          </View>
        )}
      </Sheet>
    </Screen>
  );
}

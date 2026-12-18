import { useState } from "react";
import { View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { campaignsOf, latestReplies, offersSentThisMonth, type CampaignSummary } from "@shared/sync/campaigns";
import { arrive, Button, Card, Chip, CountUp, Headline, haptic, Muted, Panel, Screen, Sheet, Text, toast, useReduceMotion, type ChipTone } from "@/ui";
import { refresh, useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { KeyValue, Stat, TitleBar } from "@/screens/business/parts";
import { audiences, shopRows } from "@/screens/business/ops";

const STATUS: Record<CampaignSummary["status"], { tone: ChipTone; text: (c: CampaignSummary) => string }> = {
  scheduled: { tone: "new", text: () => "Scheduled" },
  sending: { tone: "wait", text: () => "Sending" },
  sent: { tone: "ok", text: (c) => (c.replies ? `Sent, ${c.replies} replied` : "Sent") },
  cancelled: { tone: "plain", text: () => "Cancelled" },
};

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
/** "Sat 19 Dec, 7:30 am", Kolkata time. */
const when = (at: number) => `${dayFmt.format(new Date(at)).replace(",", "")}, ${timeFmt.format(new Date(at)).toLowerCase()}`;

/**
 * B34 WhatsApp campaigns (phone layout), synced with the website: how many customers agreed to
 * offers, each campaign's progress (sent, delivered, read, replied) as WhatsApp reports it, and what
 * customers write back, live.
 */
export default function Campaigns() {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const client = useClient();
  const now = useClock(60_000);
  const reduce = useReduceMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = shopId ? campaignsOf(world, shopId, now) : [];
  const open = list.find((c) => c.id === openId) ?? null;
  const replies = shopId ? latestReplies(world, shopId, 8) : [];
  const a = audiences(shopId ? shopRows(world, shopId).customers : [], now);
  const shopName = shopId ? (world.shops[shopId]?.name ?? "") : "";
  const words = (text: string) => (text.startsWith(`${shopName}: `) ? text.slice(shopName.length + 2) : text);

  const cancel = (c: CampaignSummary) => {
    if (!shopId) return;
    const result = client.mutate("campaign.cancel", { shopId, campaignId: c.id });
    if (!result.ok) return toast(result.error, { tone: "bad" });
    setOpenId(null);
    haptic.success();
    toast(`${c.name} cancelled, the messages not sent yet won't go`, { tone: "ok" });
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
        <Stat label="Offers sent this month" sub="reached WhatsApp" style={{ flexBasis: "100%" }}>
          <CountUp to={shopId ? offersSentThisMonth(world, shopId, now) : 0} size={28} lh={1.1} />
        </Stat>
      </View>
      <LayoutAnimationConfig skipEntering>
        <View style={{ marginTop: 8 }}>
          {list.map((c) => (
            <Animated.View key={c.id} entering={reduce ? undefined : arrive.fromTop} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
              <Card onPress={() => setOpenId(c.id)} role="button" accessibilityLabel={`${c.name}, ${STATUS[c.status].text(c)}`} style={{ padding: 16, marginTop: 8 }}>
                <Text weight={600}>{c.name}</Text>
                <Muted size={14}>
                  {c.count} customers, {when(c.at)}
                </Muted>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                  {c.status === "scheduled" || c.status === "cancelled" ? (
                    <View />
                  ) : (
                    <Text size={14} style={{ flexShrink: 1 }}>
                      {`${c.delivered} delivered, ${c.read} read`}
                    </Text>
                  )}
                  <Chip tone={STATUS[c.status].tone}>{STATUS[c.status].text(c)}</Chip>
                </View>
              </Card>
            </Animated.View>
          ))}
          {!list.length && <Muted style={{ marginTop: 12 }}>No campaigns yet, send an offer to the customers who agreed to hear from you</Muted>}
        </View>
      </LayoutAnimationConfig>

      <Headline size={20} style={{ marginTop: 24 }}>
        Replies on WhatsApp
      </Headline>
      {replies.length ? (
        <Panel style={{ paddingVertical: 4, paddingHorizontal: 16, marginTop: 8 }}>
          {replies.map((r) => (
            <View key={r.id} style={{ paddingVertical: 12, gap: 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <Text weight={600} style={{ flexShrink: 1 }}>
                  {r.name}
                </Text>
                <Muted size={13}>{when(r.at)}</Muted>
              </View>
              <Text size={15}>{r.text}</Text>
            </View>
          ))}
        </Panel>
      ) : (
        <Muted style={{ marginTop: 8 }}>What customers write back to your offers and updates shows here as it comes in</Muted>
      )}
      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Offers go from VyapaarMate&apos;s WhatsApp number in your shop&apos;s name, only to customers who agreed, never between 9 pm and 7 am, and a STOP reply ends them
        </Text>
      </Panel>

      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open?.name ?? "Campaign"}>
        {open && (
          <View>
            <Headline size={24}>{open.name}</Headline>
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <Chip tone={STATUS[open.status].tone}>{STATUS[open.status].text(open)}</Chip>
            </View>
            <Text size={15} style={{ marginTop: 12 }}>
              {open.status === "scheduled" ? `Goes on ${when(open.at)}` : `${open.status === "cancelled" ? "Was for" : "Went on"} ${when(open.at)}`}
            </Text>
            <Muted size={14} style={{ marginTop: 8 }}>
              {words(open.text)}
            </Muted>
            <View style={{ marginTop: 12 }}>
              <KeyValue k="Customers">{String(open.count)}</KeyValue>
              <KeyValue k="Reached WhatsApp">{String(open.sent)}</KeyValue>
              <KeyValue k="Delivered">{String(open.delivered)}</KeyValue>
              <KeyValue k="Read">{String(open.read)}</KeyValue>
              <KeyValue k="Replied">{String(open.replies)}</KeyValue>
              <KeyValue k="Not sent">{String(open.failed + open.stopped)}</KeyValue>
            </View>
            <View style={{ gap: 8, marginTop: 16 }}>
              {(open.status === "scheduled" || open.status === "sending") && (
                <Button size="md" full tone="danger" haptic="warning" onPress={() => cancel(open)}>
                  Cancel this campaign
                </Button>
              )}
              <Button size="md" full tone="ghost" onPress={() => setOpenId(null)}>
                Close
              </Button>
            </View>
          </View>
        )}
      </Sheet>
    </Screen>
  );
}

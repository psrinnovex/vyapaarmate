import { useState } from "react";
import { Linking, View } from "react-native";
import { phone } from "@shared/sync/format";
import { Act, Button, Card, Chip, color, Muted, Num, Screen, Sheet, Text, toast } from "@/ui";
import { refresh, SYNC_MODE, useClient, useClock, useSnapshot } from "@/sync";
import { toSendByHand, whatsAppCounts } from "@shared/whatsapp";
import { routes } from "@/routes";
import { Note, SettingRow, TitleHead } from "@/screens/business/forms";
import { useShop } from "@/screens/business/settings/board";

const TEMPLATES: { title: string; kind: string; approved: boolean }[] = [
  { title: "Order received", kind: "Order updates", approved: true },
  { title: "Ready for pickup", kind: "Order updates", approved: true },
  { title: "Weekend offer", kind: "Offers", approved: true },
  { title: "New evening menu", kind: "Offers", approved: false },
];

/** B45 WhatsApp: the number messages go from, the message templates, and who said STOP to offers. */
export default function WhatsAppSettings() {
  const shop = useShop();
  const { world } = useSnapshot();
  const [open, setOpen] = useState(false);
  const stopped = shop ? Object.values(world.customers).filter((c) => c.shopId === shop.id && !c.offers) : [];
  const demo = SYNC_MODE === "demo";

  return (
    <Screen pad={[48, 18, 0]} onRefresh={refresh}>
      <TitleHead title="WhatsApp" back={routes.business.more} />
      {demo ? (
        <>
          <Card style={{ padding: 16, marginTop: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text weight={600}>{shop?.phone ? phone(shop.phone) : "+91 98490 12345"}</Text>
              <Chip tone="ok">Connected</Chip>
            </View>
            <Muted size={14}>{`${shop?.name ?? "Sri Sai Tiffins"}, WhatsApp Business. Messages go from your number.`}</Muted>
          </Card>
          <Text weight={600} style={{ marginTop: 16 }}>
            Message templates
          </Text>
          <View style={{ marginTop: 4 }}>
            {TEMPLATES.map((t, i) => (
              <SettingRow key={t.title} title={t.title} bold={false} sub={t.kind} divider={i < TEMPLATES.length - 1} right={t.approved ? <Chip tone="ok">Approved</Chip> : <Chip tone="wait">With Meta</Chip>} />
            ))}
          </View>
        </>
      ) : shop ? (
        <Updates shopId={shop.id} />
      ) : null}
      <Text weight={600} style={{ marginTop: 16 }}>
        Stopped offers
      </Text>
      <SettingRow
        title={`${stopped.length} ${stopped.length === 1 ? "customer" : "customers"}`}
        bold={false}
        sub="They never get offers again from this shop"
        divider={false}
        right={
          <Text>
            <Act onPress={() => setOpen(true)}>See list</Act>
          </Text>
        }
      />
      <Note style={{ marginTop: 8 }}>
        {demo
          ? "On Free, updates open WhatsApp on your phone with the message ready to send. Growth and Pro send them by themselves."
          : "When an update can't go by itself, it shows here and on the order, with a button that opens WhatsApp on your phone with the message written"}
      </Note>
      <Sheet open={open} onClose={() => setOpen(false)} label="Stopped offers" title="Stopped offers">
        <Muted size={14}>They still get order updates. Offers and campaigns never include them.</Muted>
        <View style={{ marginTop: 8 }}>
          {stopped.length ? (
            stopped.map((c, i) => <SettingRow key={c.id} title={c.name} bold={false} divider={i < stopped.length - 1} right={<Muted size={14}>{`${c.orders} ${c.orders === 1 ? "order" : "orders"}`}</Muted>} />)
          ) : (
            <Muted style={{ paddingVertical: 12 }}>No one has said STOP</Muted>
          )}
        </View>
        <Button tone="out" full style={{ marginTop: 16 }} onPress={() => setOpen(false)}>
          Close
        </Button>
      </Sheet>
    </Screen>
  );
}

/** The shop's real WhatsApp updates: who agreed, how the last 30 days went, and the ones to send by hand. */
function Updates({ shopId }: { shopId: string }) {
  const { world } = useSnapshot();
  const client = useClient();
  const now = useClock(60_000);
  const agreed = Object.values(world.customers).filter((c) => c.shopId === shopId && c.updates).length;
  const counts = whatsAppCounts(world, shopId, now);
  const waiting = toSendByHand(world, shopId, now);
  const send = (id: string, link: string) => {
    void Linking.openURL(link)
      .then(() => client.mutate("message.sent", { messageId: id }))
      .catch(() => toast("WhatsApp didn't open on this phone", { tone: "bad" }));
  };
  return (
    <>
      <Card style={{ padding: 16, marginTop: 8 }}>
        <Text weight={600}>Order updates on WhatsApp</Text>
        <Muted size={14}>{agreed ? `${agreed} ${agreed === 1 ? "customer has" : "customers have"} agreed to get them` : "Customers choose to get them when they order"}</Muted>
        <Muted size={14}>They go from VyapaarMate&apos;s WhatsApp number in your shop&apos;s name, and replies show on Campaigns</Muted>
      </Card>
      <Text weight={600} style={{ marginTop: 16 }}>
        Last 30 days
      </Text>
      <View style={{ marginTop: 4 }}>
        <SettingRow title="Sent" bold={false} right={<Num size={16}>{String(counts.sent)}</Num>} />
        <SettingRow title="Not sent" bold={false} divider={counts.sending > 0} right={<Num size={16} color={counts.notSent ? color.alert : undefined}>{String(counts.notSent)}</Num>} />
        {counts.sending > 0 ? <SettingRow title="Sending now" bold={false} divider={false} right={<Num size={16}>{String(counts.sending)}</Num>} /> : null}
      </View>
      {waiting.length ? (
        <>
          <Text weight={600} style={{ marginTop: 16 }}>
            Send from your phone
          </Text>
          <View style={{ marginTop: 4 }}>
            {waiting.map((w, i) => (
              <SettingRow
                key={w.message.id}
                title={w.name}
                bold={false}
                sub={w.message.text.replace(/^[^:]+: /, "")}
                divider={i < waiting.length - 1}
                right={
                  <Button size="sm" tone="out" testID="send-by-hand" onPress={() => send(w.message.id, w.link)}>
                    Send
                  </Button>
                }
              />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

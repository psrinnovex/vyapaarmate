import { useState } from "react";
import { View } from "react-native";
import { phone } from "@shared/sync/format";
import { Act, Button, Card, Chip, Muted, Screen, Sheet, Text } from "@/ui";
import { refresh, SYNC_MODE, useSnapshot } from "@/sync";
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
      <Card style={{ padding: 16, marginTop: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text weight={600}>{shop?.phone ? phone(shop.phone) : "+91 98490 12345"}</Text>
          {demo ? <Chip tone="ok">Connected</Chip> : null}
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
      <Note style={{ marginTop: 8 }}>On Free, updates open WhatsApp on your phone with the message ready to send. Growth and Pro send them by themselves.</Note>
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

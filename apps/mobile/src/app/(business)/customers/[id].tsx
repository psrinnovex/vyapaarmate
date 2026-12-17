import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { date, inr, phone } from "@shared/sync/format";
import type { Customer, Shop } from "@shared/sync/model";
import { Button, Card, Chip, color, CountUp, ErrorText, Field, Headline, haptic, Muted, Num, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { refresh, useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Missing, Stat, TitleBar } from "@/screens/business/parts";
import { DEFAULT_REMINDER, dayMonth, firstName, habits, lastVisit } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";

/**
 * B31 Customer: their orders, what they usually have, what they agreed to on WhatsApp, a reminder
 * (only to customers who agreed to offers; message.remind) and a private note for staff (kept on
 * this phone, as the website keeps it in the browser).
 */
export default function CustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const shop = shopId ? world.shops[shopId] : undefined;
  const customer = id ? world.customers[id] : undefined;

  if (!ready || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <TitleBar title="Customer" backTo={routes.business.customers as string} />
        <Skeleton h={16} w={220} style={{ marginTop: 4 }} />
        <Skeleton h={140} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }
  if (!customer || customer.shopId !== shop.id) {
    return (
      <Screen pad={[48, 16, 0]}>
        <TitleBar title="Customer not found" backTo={routes.business.customers as string} />
        <Missing text="We couldn't find this customer in your shop. They may have asked us to delete their data." back="All customers" onBack={() => router.replace(routes.business.customers)} />
      </Screen>
    );
  }
  return <CustomerPage key={customer.id} c={customer} shop={shop} />;
}

function CustomerPage({ c, shop }: { c: Customer; shop: Shop }) {
  const { world } = useSnapshot();
  const client = useClient();
  const ops = useOps(shop.id);
  const now = useClock(60_000);
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState(DEFAULT_REMINDER);
  const [tried, setTried] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const h = habits(world, c);
  const saved = ops.notes[c.id] ?? "";
  const usual =
    h.top
      .slice(0, 2)
      .map((n, i) => (i ? n.toLowerCase() : n))
      .join(", ") || "Not yet known";
  const textErr = text.trim().length < 8 ? "Write a few words, at least 8 letters" : "";

  const saveNote = () => {
    if (note === null || note.trim() === saved) return;
    setOps(shop.id, (s) => ({ notes: { ...s.notes, [c.id]: note.trim() } }));
    setNote(null);
    toast("Note saved", { tone: "ok" });
  };
  const send = () => {
    setTried(true);
    if (textErr) {
      haptic.error();
      return;
    }
    if (!client.mutate("message.remind", { shopId: shop.id, customerId: c.id, text: text.trim() }).ok) return;
    haptic.success();
    setSheet(false);
    toast(`Reminder queued for ${c.name}, WhatsApp settings shows it if it needs sending from your phone`, { tone: "ok" });
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title={c.name} backTo={routes.business.customers as string} />
      <Muted size={15} style={{ marginTop: 4 }}>
        {phone(c.phone)}, first order {date(c.firstAt)}
      </Muted>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <Stat label="Orders" style={{ flexBasis: "47%", flexGrow: 1 }}>
          <CountUp to={c.orders} size={28} lh={1.1} />
        </Stat>
        <Stat label="Spent" style={{ flexBasis: "47%", flexGrow: 1 }}>
          <CountUp to={c.spent} format={(n) => inr(Math.round(n))} size={28} lh={1.1} />
        </Stat>
        <Stat label="Usual order" style={{ flexBasis: "47%", flexGrow: 1 }}>
          <Num size={22} lh={1.15} numberOfLines={2}>
            {usual}
          </Num>
        </Stat>
        <Stat label="Last seen" style={{ flexBasis: "47%", flexGrow: 1 }}>
          <Num size={22} lh={1.15}>
            {lastVisit(c.lastAt, now)}
          </Num>
        </Stat>
      </View>

      <Headline size={22} style={{ marginTop: 20 }}>
        Orders
      </Headline>
      <View style={{ marginTop: 4 }}>
        {h.orders.slice(0, 20).map((o, i, list) => (
          <Pressable
            key={o.id}
            onPress={() => router.push(routes.business.order(o.id))}
            accessibilityRole="link"
            accessibilityLabel={`Order ${o.token}, ${dayMonth(o.createdAt)}, ${inr(o.total)}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              paddingVertical: 12,
              borderBottomWidth: i === list.length - 1 ? 0 : 1,
              borderBottomColor: color.rule,
              backgroundColor: pressed ? color.counter : "transparent",
            })}
          >
            <Num size={16} style={{ width: 48 }}>
              #{o.token}
            </Num>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={14} numberOfLines={1}>
                {o.lines.map((l, n) => `${n ? l.name.toLowerCase() : l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}`).join(", ")}
              </Text>
              <Muted size={13}>{dayMonth(o.createdAt)}</Muted>
            </View>
            <Text size={15}>{inr(o.total)}</Text>
          </Pressable>
        ))}
        {!h.orders.length && <Muted style={{ paddingVertical: 8 }}>Earlier orders are in Reports. None today.</Muted>}
      </View>

      <Headline size={22} style={{ marginTop: 20 }}>
        Consent
      </Headline>
      <Card style={{ paddingHorizontal: 16, marginTop: 8 }}>
        <ConsentRow title="Order updates on WhatsApp" yes={c.updates} since={c.firstAt} divider />
        <ConsentRow title="Offers on WhatsApp" yes={c.offers} since={c.firstAt} />
      </Card>
      <Button size="sm" tone="out" disabled={!c.offers} onPress={() => setSheet(true)} style={{ marginTop: 12 }}>
        Send a reminder
      </Button>
      <Muted size={13} style={{ marginTop: 8 }}>
        Reminders and offers go only to customers who agreed to offers. {c.offers ? `${firstName(c.name)} has.` : `${firstName(c.name)} hasn't.`}
      </Muted>
      <Field
        label="Private note (only staff see it)"
        value={note ?? saved}
        onChangeText={setNote}
        onBlur={saveNote}
        placeholder="Like: extra chutney, comes after 12:30"
        multiline
        rows={2}
        style={{ marginTop: 16 }}
      />
      <Text size={15} style={{ marginTop: 16, marginBottom: 8 }}>
        <Text size={15} weight={700} color={color.alert} onPress={() => router.push(routes.business.settings.privacy)} accessibilityRole="link">
          Delete customer data
        </Text>
      </Text>

      <Sheet open={sheet} onClose={() => setSheet(false)} label={`Reminder to ${c.name}`} title={`Reminder to ${firstName(c.name)}`}>
        <Field label="Message" value={text} onChangeText={setText} multiline rows={3} invalid={tried && !!textErr} style={{ marginTop: 8 }} />
        {tried && textErr ? <ErrorText style={{ marginTop: 8 }}>{textErr}</ErrorText> : null}
        <Muted size={14} style={{ marginTop: 8 }}>
          Sent as “{shop.name}: {text.trim()}”. Meta&apos;s charge is about ₹1, billed to you.
        </Muted>
        <Button size="lg" full haptic="none" onPress={send} style={{ marginTop: 16 }}>
          Send on WhatsApp
        </Button>
      </Sheet>
    </Screen>
  );
}

function ConsentRow({ title, yes, since, divider }: { title: string; yes: boolean; since: number; divider?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: divider ? 1 : 0, borderBottomColor: color.rule }}>
      <View style={{ flex: 1 }}>
        <Text lh={1.35}>{title}</Text>
        <Muted size={14}>{yes ? `Agreed ${date(since)}, at checkout` : "Never agreed"}</Muted>
      </View>
      <Chip tone={yes ? "ok" : "plain"}>{yes ? "Yes" : "No"}</Chip>
    </View>
  );
}

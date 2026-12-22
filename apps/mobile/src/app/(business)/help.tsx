import { useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { date, time } from "@shared/sync/format";
import { answerQuestion } from "@shared/mitra/answer";
import { Act, Button, Chip, color, Field, Flash, Icon, Muted, Night, Screen, Sheet, Text, toast } from "@/ui";
import { SYNC_MODE, useBusinessId, useClient, usePlatform, useSnapshot } from "@/sync";
import { TitleBar } from "@/screens/business/parts";
import { MitraChat, type Handoff } from "@/screens/support/mitra-chat";
import { TicketSheet, ticketStatus } from "@/screens/support/ticket-sheet";
import { urgentLine } from "@shared/company";

interface Guide {
  title: string;
  length: string;
  steps: string[];
}

const GUIDES: Guide[] = [
  {
    title: "Take your first order",
    length: "3 min video",
    steps: [
      "Keep the counter screen open; new orders ring and show at the top.",
      "Tap Accept order. The customer gets a WhatsApp update.",
      "When it's ready, tap Mark ready. Tap Picked up when they collect it.",
    ],
  },
  {
    title: "Confirm UPI payments with Received",
    length: "2 min read",
    steps: [
      "Money goes straight to your bank; VyapaarMate never holds it.",
      "When your soundbox or bank app shows the amount, open Money and tap Received.",
      "Not there yet? Tap Not yet. At closing, Payments to check shows anything left.",
    ],
  },
  {
    title: "Print the QR standee",
    length: "2 min read",
    steps: ["Open QR and share kit.", "Choose the standee size and print it on thick paper.", "Customers scan it to open your shop page and order."],
  },
  {
    title: "Add a staff member",
    length: "1 min read",
    steps: ["Open Staff and roles and tap Add.", "Choose what they can do: cashier, manager or kitchen.", "They pick a 4-digit PIN for the counter screen."],
  },
];

const WHO: Record<string, string> = { team: "Support", mitra: "Mitra", shop: "You" };

/**
 * B40 Help: ask Mitra (who hands the chat to a person from VyapaarMate support when needed), short
 * guides, and the shop's chats with support, live, with replies. As on the website's Help.
 */
export default function Help() {
  "use no memo"; // Reads what the team set, which the compiler can't see change.
  usePlatform();
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const client = useClient();
  const params = useLocalSearchParams<{ ticket?: string }>();
  const [query, setQuery] = useState("");
  const [guide, setGuide] = useState<Guide | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [chat, setChat] = useState(false);

  // A tapped notification about a reply opens that chat.
  const [linked, setLinked] = useState<string | undefined>(undefined);
  if (params.ticket !== linked) {
    setLinked(params.ticket);
    if (params.ticket) setOpenId(params.ticket);
  }

  const q = query.trim().toLowerCase();
  const match = (text: string) => !q || text.toLowerCase().includes(q);
  const guides = GUIDES.filter((g) => match(`${g.title} ${g.steps.join(" ")}`));
  const all = useMemo(
    () =>
      Object.values(world.tickets)
        .filter((t) => t.shopId === shopId && !t.phone && !t.account)
        .sort((a, b) => (b.thread?.at(-1)?.at ?? b.at) - (a.thread?.at(-1)?.at ?? a.at)),
    [world.tickets, shopId],
  );
  const tickets = all.filter((t) => match(`${t.subject} ${t.thread?.map((m) => m.text).join(" ") ?? ""}`));
  const ticket = openId ? (world.tickets[openId] ?? null) : null;

  // A question about the shop's own numbers is answered from its records, as on Ask Mitra.
  const fromShop = (question: string) => {
    if (!shopId) return null;
    const a = answerQuestion(question, { world, shopId, now: Date.now() });
    return a.topic && a.text ? a.text : null;
  };

  const handoff = ({ asked, detail, device }: Handoff) => {
    if (!shopId) return false;
    if (SYNC_MODE === "demo") {
      toast("This is a demo, so nothing reaches support; in the live app a person from VyapaarMate support replies here", { tone: "info", ms: 5000 });
      return false;
    }
    // Without a chat the first words of the message are the subject.
    const flat = detail.replace(/\s+/g, " ");
    const subject = asked.length ? "" : flat.length <= 60 ? flat : flat.slice(0, 60).replace(/\s+\S*$/, "") || flat.slice(0, 60);
    const r = client.mutate("ticket.ask", { shopId, subject, detail, asked, device });
    if (!r.ok) return false; // The refusal shows as a toast.
    setChat(false);
    setOpenId(`tk_${r.id}`);
    toast("Sent to VyapaarMate support; their reply shows here within 24 hours", { tone: "ok", ms: 4500 });
    return true;
  };

  const row = (key: string, title: string, sub: string, onPress: () => void, last: boolean, right?: ReactNode) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.rule,
        backgroundColor: pressed ? color.counter : "transparent",
      })}
    >
      <View style={{ flex: 1 }}>
        <Text lh={1.35}>{title}</Text>
        <Muted size={14}>{sub}</Muted>
      </View>
      {right}
    </Pressable>
  );

  return (
    <Screen pad={[48, 16, 0]}>
      <TitleBar title="Help" />
      <Night
        onPress={() => setChat(true)}
        role="button"
        accessibilityLabel="Ask Mitra"
        style={{ flexDirection: "row", gap: 12, alignItems: "center", borderRadius: 14, padding: 16, marginTop: 8 }}
      >
        <Icon name="chat" size={24} color={color.paper} />
        <View style={{ flex: 1 }}>
          <Text weight={600}>Ask Mitra</Text>
          <Text size={13} color={color.nightMuted}>
            Answers at once from VyapaarMate&apos;s help; a person from support takes over when needed
          </Text>
        </View>
      </Night>
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Search help"
        accessibilityLabel="Search help"
        pre={<Icon name="search" size={20} color={color.smoke} />}
        returnKeyType="search"
        autoCorrect={false}
        boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
        style={{ marginTop: 16 }}
      />
      {guides.length > 0 && (
        <Text weight={700} style={{ marginTop: 16 }}>
          Guides
        </Text>
      )}
      <View style={{ marginTop: 4 }}>{guides.map((g, i) => row(g.title, g.title, g.length, () => setGuide(g), i === guides.length - 1))}</View>
      {tickets.length > 0 && (
        <Text weight={600} style={{ marginTop: 16 }}>
          Your chats with support
        </Text>
      )}
      <View style={{ marginTop: 4 }}>
        {tickets.map((t, i) => {
          const last = t.thread?.at(-1);
          const chip = ticketStatus(t);
          return row(
            t.id,
            t.subject,
            last ? `${WHO[last.by] ?? last.name}, ${date(last.at)} ${time(last.at)}` : `Sent ${date(t.at)}`,
            () => setOpenId(t.id),
            i === tickets.length - 1,
            <Flash id={t.id}>
              <Chip tone={chip.tone}>{chip.text}</Chip>
            </Flash>,
          );
        })}
      </View>
      {!guides.length && !tickets.length && (
        <Text style={{ marginTop: 16 }}>
          Nothing matches “{query.trim()}”;{" "}
          <Act weight={600} onPress={() => setChat(true)}>
            ask Mitra instead
          </Act>
        </Text>
      )}
      {urgentLine() ? (
        <Muted size={13} style={{ marginTop: 12, marginBottom: 16 }}>
          {urgentLine()}
        </Muted>
      ) : null}

      <Sheet open={!!guide} onClose={() => setGuide(null)} label={guide?.title ?? "Guide"} title={guide?.title}>
        {guide && (
          <View style={{ gap: 8, marginTop: 12 }}>
            {guide.steps.map((s, i) => (
              <View key={s} style={{ flexDirection: "row", gap: 8 }}>
                <Text variant="num" size={16} style={{ width: 20 }}>
                  {i + 1}.
                </Text>
                <Text style={{ flex: 1 }}>{s}</Text>
              </View>
            ))}
            <Button size="md" full tone="out" onPress={() => setGuide(null)} style={{ marginTop: 8 }}>
              Done
            </Button>
          </View>
        )}
      </Sheet>
      <TicketSheet ticket={ticket} mine="shop" onClose={() => setOpenId(null)} />
      <Sheet open={chat} onClose={() => setChat(false)} label="Ask Mitra" title="Ask Mitra">
        <MitraChat asker="owner" fromShop={fromShop} onHandoff={handoff} />
      </Sheet>
    </Screen>
  );
}

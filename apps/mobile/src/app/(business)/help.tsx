import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { date } from "@shared/sync/format";
import { Act, Button, Chip, color, ErrorText, Field, Headline, haptic, Icon, Muted, Night, Panel, Screen, Sheet, Text, toast, type ChipTone } from "@/ui";
import { SYNC_MODE, useBusinessId } from "@/sync";
import { TitleBar } from "@/screens/business/parts";
import { setOps, useOps, type LocalTicket } from "@/screens/business/ops-store";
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

/** The board's two earlier tickets, for the demo only. */
const DEMO_TICKETS: LocalTicket[] = [
  { id: "T-20488", subject: "Customer paid twice", at: 0, status: "Answered" },
  { id: "T-20311", subject: "Change shop name", at: 0, status: "Closed" },
];
const demo = SYNC_MODE === "demo";
const TONE: Record<LocalTicket["status"], ChipTone> = { Waiting: "wait", Answered: "new", Closed: "plain" };

/**
 * B40 Help: chat with support, short guides and your tickets. Messages to support are kept on this
 * phone for now, as the website keeps them in the browser, and the screen says so.
 */
export default function Help() {
  const shopId = useBusinessId();
  const ops = useOps(shopId);
  const [query, setQuery] = useState("");
  const [guide, setGuide] = useState<Guide | null>(null);
  const [ticket, setTicket] = useState<LocalTicket | null>(null);
  const [chat, setChat] = useState(false);
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);

  const q = query.trim().toLowerCase();
  const match = (text: string) => !q || text.toLowerCase().includes(q);
  const guides = GUIDES.filter((g) => match(`${g.title} ${g.steps.join(" ")}`));
  const tickets = [...ops.tickets, ...(demo ? DEMO_TICKETS : [])].filter((t) => match(`${t.id} ${t.subject}`));
  const short = message.trim().length < 5;

  const send = () => {
    setTried(true);
    if (short || !shopId) {
      haptic.error();
      return;
    }
    const t: LocalTicket = { id: `T-${20500 + ops.tickets.length + 1}`, subject: message.trim().slice(0, 60), at: Date.now(), status: "Waiting" };
    setOps(shopId, (s) => ({ tickets: [t, ...s.tickets] }));
    setChat(false);
    setMessage("");
    setTried(false);
    haptic.success();
    toast(demo ? `Sent. Support replies here as ${t.id}, usually within 30 minutes.` : `Saved on this phone as ${t.id}. Support doesn't receive these yet.`, { tone: demo ? "ok" : "info", ms: 5000 });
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
    <Screen pad={[48, 20, 0]}>
      <TitleBar title="Help" />
      <Night
        onPress={() => setChat(true)}
        role="button"
        accessibilityLabel="Chat with support"
        style={{ flexDirection: "row", gap: 12, alignItems: "center", borderRadius: 14, padding: 16, marginTop: 8 }}
      >
        <Icon name="chat" size={24} color={color.paper} />
        <View style={{ flex: 1 }}>
          <Text weight={700}>Chat with support</Text>
          <Text size={13} color={color.nightMuted}>
            Telugu, Kannada, Hindi or English. A person joins when you ask.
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
        <Text weight={700} style={{ marginTop: 16 }}>
          Your tickets
        </Text>
      )}
      <View style={{ marginTop: 4 }}>
        {tickets.map((t, i) =>
          row(
            t.id,
            `${t.id} ${t.subject}`,
            t.status === "Waiting" ? (demo ? "Sent, waiting for a reply" : `Saved on this phone, ${date(t.at)}`) : t.status === "Answered" ? "Replied 1 h ago" : "Closed 12 Nov",
            () => setTicket(t),
            i === tickets.length - 1,
            <Chip tone={TONE[t.status]}>{t.status === "Waiting" && !demo ? "Saved" : t.status}</Chip>,
          ),
        )}
      </View>
      {!guides.length && !tickets.length && (
        <Text style={{ marginTop: 16 }}>
          Nothing matches “{query.trim()}”.{" "}
          <Act weight={600} onPress={() => setChat(true)}>
            Ask support instead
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
      <Sheet open={!!ticket} onClose={() => setTicket(null)} label={ticket ? `Ticket ${ticket.id}` : "Ticket"}>
        {ticket && (
          <View>
            <Headline size={24}>
              {ticket.id} {ticket.subject}
            </Headline>
            <Muted size={14} style={{ marginTop: 4 }}>
              {ticket.at ? `${demo ? "Sent" : "Saved"} ${date(ticket.at)}` : "From your earlier chats"}
            </Muted>
            <Panel style={{ padding: 16, marginTop: 12 }}>
              <Text size={15}>
                {ticket.status === "Waiting"
                  ? demo
                    ? "We have your message. A person from support replies here, in your language."
                    : "This message is saved on this phone. Support doesn't receive these yet."
                  : ticket.status === "Answered"
                    ? "Support: Refund the second payment from your UPI app, then add its reference in Payments to check. Reply here if it doesn't show."
                    : "Support: Your shop name is updated everywhere. Closing this ticket."}
              </Text>
            </Panel>
            <Button size="md" full tone="out" onPress={() => setTicket(null)} style={{ marginTop: 16 }}>
              Close
            </Button>
          </View>
        )}
      </Sheet>
      <Sheet open={chat} onClose={() => setChat(false)} label="Chat with support" title="Chat with support">
        <Muted size={14} style={{ marginTop: 4 }}>
          {demo ? "Write in Telugu, Kannada, Hindi or English. Demo: messages stay on this phone." : "Write in Telugu, Kannada, Hindi or English. For now your message stays on this phone."}
        </Muted>
        <Field label="Your question" value={message} onChangeText={setMessage} multiline rows={4} invalid={tried && short} style={{ marginTop: 12 }} />
        {tried && short ? <ErrorText style={{ marginTop: 8 }}>Write a few words about what went wrong</ErrorText> : null}
        <Button size="lg" full haptic="none" onPress={send} style={{ marginTop: 16 }}>
          Send
        </Button>
      </Sheet>
    </Screen>
  );
}

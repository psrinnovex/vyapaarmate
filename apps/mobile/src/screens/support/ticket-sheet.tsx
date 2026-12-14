import { useState } from "react";
import { ScrollView, View } from "react-native";
import { date, time } from "@shared/sync/format";
import type { Ticket, TicketMessage } from "@shared/sync/model";
import { Button, Chip, color, Field, Headline, Muted, Sheet, Text, type ChipTone } from "@/ui";
import { useClient } from "@/sync";

const STATUS: Record<Ticket["status"], { text: string; tone: ChipTone }> = {
  OPEN: { text: "With support", tone: "wait" },
  WAITING: { text: "Replied", tone: "new" },
  RESOLVED: { text: "Closed", tone: "plain" }
};

export const ticketStatus = (ticket: Ticket) => STATUS[ticket.status];

/** Who wrote a message, as the asker sees it. */
function author(m: TicketMessage, mine: TicketMessage["by"]) {
  if (m.by === mine) return "You";
  if (m.by === "team") return "VyapaarMate support";
  if (m.by === "mitra") return "Mitra, from help";
  return m.name;
}

/** One chat with support: the whole thread, live, and a reply that puts it back in the team's queue. */
export function TicketSheet({ ticket, mine, onClose }: { ticket: Ticket | null; mine: "shop" | "customer"; onClose: () => void }) {
  const client = useClient();
  const [reply, setReply] = useState("");
  const send = () => {
    if (!ticket || !reply.trim()) return;
    if (client.mutate("ticket.reply", { ticketId: ticket.id, text: reply.trim() }).ok) setReply("");
  };
  const thread: TicketMessage[] = ticket ? (ticket.thread?.length ? ticket.thread : [{ by: mine, name: ticket.from, text: ticket.detail || ticket.subject, at: ticket.at }]) : [];
  return (
    <Sheet open={!!ticket} onClose={onClose} label={ticket ? ticket.subject : "Chat with support"}>
      {ticket && (
        <View>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Chip tone={STATUS[ticket.status].tone}>{STATUS[ticket.status].text}</Chip>
            <Muted size={13}>Sent {date(ticket.at)}</Muted>
          </View>
          <Headline size={24} style={{ marginTop: 8 }}>
            {ticket.subject}
          </Headline>
          <ScrollView style={{ maxHeight: 360, marginTop: 12 }} contentContainerStyle={{ gap: 8 }} accessibilityLiveRegion="polite">
            {thread.map((m, i) => {
              const own = m.by === mine;
              return (
                <View key={i} style={{ alignSelf: own ? "flex-end" : "flex-start", maxWidth: "88%", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: own ? color.ink : color.counter }}>
                  <Text size={12} weight={600} color={own ? color.paper : color.leaf}>
                    {author(m, mine)}, {time(m.at)}
                  </Text>
                  <Text size={15} color={own ? color.paper : color.ink}>
                    {m.text}
                  </Text>
                </View>
              );
            })}
            {ticket.status === "OPEN" ? <Muted size={13}>Support has this; their reply shows here the moment they send it</Muted> : null}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
            <Field value={reply} onChangeText={setReply} maxLength={1000} placeholder={ticket.status === "RESOLVED" ? "Write to open it again" : "Reply"} accessibilityLabel="Your reply" returnKeyType="send" onSubmitEditing={send} style={{ flex: 1 }} />
            <Button onPress={send}>Send</Button>
          </View>
        </View>
      )}
    </Sheet>
  );
}

import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from "react-native-reanimated";
import * as WebBrowser from "expo-web-browser";
import { time } from "@shared/sync/format";
import { Arrive, Button, Chip, color, Field, Flash, haptic, Icon, Muted, Screen, Sheet, Text, useReduceMotion } from "@/ui";
import { API_URL, refresh, useAccount } from "@/sync";
import { dayMonth, searchFaqs, supportAnswer, ticketChip, ticketRef, ticketsOf, type Faq } from "@/screens/customer/account-data";
import { PageHead, Section } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";

/** C30 Help: search the common questions, your tickets (reports from your orders, live), and chat with support. */
export default function Help() {
  const { account } = useAccount();
  const { ready, world } = useMyOrders();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [chat, setChat] = useState(false);
  const list = searchFaqs(query);
  const tickets = ticketsOf(world, account?.phone ?? null);

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <>
          <Button size="lg" full icon="chat" onPress={() => setChat(true)}>
            Chat with support
          </Button>
          <Text size={13} muted center>
            Answers come from the help list for now
          </Text>
        </>
      }
    >
      <PageHead title="Help" clay="woman_technologist" claySize={44} />
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Search help, like refund or OTP"
        accessibilityLabel="Search help"
        returnKeyType="search"
        autoCorrect={false}
        pre={<Icon name="search" size={20} color={color.smoke} />}
        style={{ marginTop: 4 }}
      />
      <Section style={{ marginTop: 20 }}>Common questions</Section>
      <View style={{ marginTop: 8 }}>
        {!list.length && <Muted style={{ paddingVertical: 12 }}>Nothing matches “{query}”. Try the chat below.</Muted>}
        {list.map((faq, i) => (
          <FaqRow key={faq.q} faq={faq} open={open === faq.q} last={i === list.length - 1} onToggle={() => setOpen(open === faq.q ? null : faq.q)} />
        ))}
      </View>
      <Section style={{ marginTop: 20 }}>Your tickets</Section>
      <View style={{ marginTop: 8 }}>
        <LayoutAnimationConfig skipEntering>
          {ready && !tickets.length && (
            <Muted size={15} style={{ paddingVertical: 8 }}>
              No tickets. Report a problem from any order and it shows here.
            </Muted>
          )}
          {tickets.map((ticket) => {
            const chip = ticketChip(ticket);
            const shop = ticket.shopId ? world.shops[ticket.shopId] : null;
            return (
              <Arrive key={ticket.id}>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text lh={1.35}>
                      {ticketRef(ticket.id)} {ticket.subject}
                    </Text>
                    <Text size={14} muted lh={1.35}>
                      {shop ? `${shop.name}, ` : ""}sent {dayMonth(ticket.at)} {time(ticket.at)}
                    </Text>
                  </View>
                  <Flash id={ticket.id}>
                    <Chip tone={chip.tone}>{chip.text}</Chip>
                  </Flash>
                </View>
              </Arrive>
            );
          })}
        </LayoutAnimationConfig>
      </View>
      <SupportChat open={chat} onClose={() => setChat(false)} />
    </Screen>
  );
}

function FaqRow({ faq, open, last, onToggle }: { faq: Faq; open: boolean; last: boolean; onToggle: () => void }) {
  const reduce = useReduceMotion();
  const border = { borderBottomWidth: last ? 0 : 1, borderBottomColor: color.rule };
  if (faq.href) {
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          haptic.select();
          void WebBrowser.openBrowserAsync(`${API_URL}${faq.href}`);
        }}
        style={({ pressed }) => [{ paddingVertical: 12, opacity: pressed ? 0.6 : 1 }, border]}
      >
        <Text lh={1.35}>{faq.q}</Text>
      </Pressable>
    );
  }
  return (
    <Animated.View layout={reduce ? undefined : LinearTransition.duration(200)} style={border}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic.select();
          onToggle();
        }}
        style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Text lh={1.35} style={{ flex: 1 }}>
          {faq.q}
        </Text>
        <Icon name="back" size={18} color={color.smoke} style={{ transform: [{ rotate: open ? "90deg" : "-90deg" }] }} />
      </Pressable>
      {open && (
        <Animated.View entering={reduce ? undefined : FadeIn.duration(200)} exiting={reduce ? undefined : FadeOut.duration(120)}>
          <Muted size={15} lh={1.5} style={{ paddingBottom: 12 }}>
            {faq.a}
          </Muted>
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** The support chat sheet. Answers come from the help list for now (as on the website). */
function SupportChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<{ from: "me" | "help"; text: string }[]>([{ from: "help", text: "Ask about an order, a refund, a code or a booking" }]);
  const scroll = useRef<ScrollView>(null);
  const ask = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m, { from: "me", text }, { from: "help", text: supportAnswer(text) }]);
    setDraft("");
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };
  return (
    <Sheet open={open} onClose={onClose} label="Chat with support" title="Support">
      <ScrollView ref={scroll} style={{ maxHeight: 320, marginTop: 12 }} contentContainerStyle={{ gap: 8 }} accessibilityLiveRegion="polite">
        {messages.map((m, i) => (
          <Arrive key={i} from="fade" style={{ alignSelf: m.from === "me" ? "flex-end" : "flex-start", maxWidth: "85%" }}>
            <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: m.from === "me" ? color.ink : color.counter }}>
              <Text size={15} color={m.from === "me" ? color.paper : color.ink}>
                {m.text}
              </Text>
            </View>
          </Arrive>
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
        <Field value={draft} onChangeText={setDraft} placeholder="Type your question" accessibilityLabel="Your message" returnKeyType="send" onSubmitEditing={ask} autoFocus style={{ flex: 1 }} />
        <Button onPress={ask}>Send</Button>
      </View>
    </Sheet>
  );
}

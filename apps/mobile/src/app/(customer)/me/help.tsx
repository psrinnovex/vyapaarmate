import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from "react-native-reanimated";
import * as WebBrowser from "expo-web-browser";
import { time } from "@shared/sync/format";
import { Arrive, Button, Chip, color, Field, Flash, haptic, Icon, Muted, Screen, Sheet, Text, toast, useReduceMotion } from "@/ui";
import { API_URL, refresh, SYNC_MODE, useAccount, useClient } from "@/sync";
import { routes } from "@/routes";
import { dayMonth, searchFaqs, ticketChip, ticketRef, ticketsOf, type Faq } from "@/screens/customer/account-data";
import { MitraChat, type Handoff } from "@/screens/support/mitra-chat";
import { TicketSheet } from "@/screens/support/ticket-sheet";
import { PageHead, Section } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";

/**
 * C30 Help: search the common questions, ask Mitra (who hands the chat to a person from VyapaarMate
 * support when needed), and your chats with support, live, with replies.
 */
export default function Help() {
  const { account } = useAccount();
  const client = useClient();
  const { ready, world } = useMyOrders();
  const params = useLocalSearchParams<{ ticket?: string }>();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [chat, setChat] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = searchFaqs(query);
  const tickets = ticketsOf(world, account);
  const ticket = openId ? (world.tickets[openId] ?? null) : null;

  // A tapped notification about a reply opens that chat.
  const [linked, setLinked] = useState<string | undefined>(undefined);
  if (params.ticket !== linked) {
    setLinked(params.ticket);
    if (params.ticket) setOpenId(params.ticket);
  }

  const handoff = ({ asked, detail, device }: Handoff) => {
    if (SYNC_MODE === "demo") {
      toast("This is a demo, so nothing reaches support; in the live app a person from VyapaarMate support replies in Help", { tone: "info", ms: 5000 });
      return false;
    }
    if (!account) {
      toast("Sign in first, so support can reply to you", { tone: "info", ms: 4500 });
      setChat(false);
      router.push(routes.customer.signIn);
      return false;
    }
    const r = client.mutate("ticket.help", { asked, detail, device, ...(account.name?.trim() ? { name: account.name.trim() } : {}) });
    if (!r.ok) return false; // The refusal shows as a toast.
    setChat(false);
    toast("Sent to VyapaarMate support; their reply shows here within 24 hours", { tone: "ok", ms: 4500 });
    return true;
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <>
          <Button size="lg" full icon="chat" onPress={() => setChat(true)}>
            Ask Mitra
          </Button>
          <Text size={13} muted center>
            Mitra answers first; a person from VyapaarMate support takes over when you need one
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
        {!list.length && <Muted style={{ paddingVertical: 12 }}>Nothing matches “{query}”; ask Mitra below</Muted>}
        {list.map((faq, i) => (
          <FaqRow key={faq.q} faq={faq} open={open === faq.q} last={i === list.length - 1} onToggle={() => setOpen(open === faq.q ? null : faq.q)} />
        ))}
      </View>
      <Section style={{ marginTop: 20 }}>Your chats with support</Section>
      <View style={{ marginTop: 8 }}>
        <LayoutAnimationConfig skipEntering>
          {ready && !tickets.length && (
            <Muted size={15} style={{ paddingVertical: 8 }}>
              Nothing yet; chats you send to support and problems you report on an order show here
            </Muted>
          )}
          {tickets.map((ticket) => {
            const chip = ticketChip(ticket);
            const shop = ticket.shopId ? world.shops[ticket.shopId] : null;
            return (
              <Arrive key={ticket.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${ticket.subject}, ${chip.text}`}
                  onPress={() => {
                    haptic.select();
                    setOpenId(ticket.id);
                  }}
                  style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
                >
                  <View style={{ flex: 1 }}>
                    <Text lh={1.35}>
                      {ticketRef(ticket.id)} {ticket.subject}
                    </Text>
                    <Text size={14} muted lh={1.35}>
                      {shop ? shop.name : "VyapaarMate support"}, sent {dayMonth(ticket.at)} {time(ticket.at)}
                    </Text>
                  </View>
                  <Flash id={ticket.id}>
                    <Chip tone={chip.tone}>{chip.text}</Chip>
                  </Flash>
                </Pressable>
              </Arrive>
            );
          })}
        </LayoutAnimationConfig>
      </View>
      <Sheet open={chat} onClose={() => setChat(false)} label="Ask Mitra" title="Ask Mitra">
        <MitraChat asker="customer" onHandoff={handoff} />
      </Sheet>
      <TicketSheet ticket={ticket} mine="customer" onClose={() => setOpenId(null)} />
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

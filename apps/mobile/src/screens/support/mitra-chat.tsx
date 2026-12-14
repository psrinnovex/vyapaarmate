import { useRef, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { starters, type Asker } from "@shared/support/mitra";
import { useMitraChat } from "@shared/support/chat";
import { Act, Arrive, Button, color, ErrorText, Field, haptic, Muted, Text } from "@/ui";
import { API_URL, APP_VERSION } from "@/sync";

/** What goes to a person: the chat so far (the rules work Mitra's replies out again), an added note, and the app version. */
export interface Handoff {
  asked: string[];
  detail: string;
  device: string;
}

/** The app version and system, nothing personal: what support needs to look into a problem. */
const device = () => `Phone app ${APP_VERSION} on ${Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : Platform.OS} ${String(Platform.Version)}`;

/**
 * Help's chat on the phone, as on the website (ui/mitra-chat): Mitra answers from VyapaarMate's help
 * and hands the chat to a person from support when it needs one or when asked. `onHandoff` sends it
 * and returns true once it is sent.
 */
export function MitraChat({ asker, fromShop, onHandoff }: { asker: Asker; fromShop?: (question: string) => string | null; onHandoff: (handoff: Handoff) => boolean }) {
  const { lines, ask, reset, asked, last } = useMitraChat(asker, fromShop);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [detail, setDetail] = useState("");
  const [tried, setTried] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const submit = (text = draft) => {
    if (!text.trim()) return;
    haptic.select();
    ask(text);
    setDraft("");
  };
  const detailBad = tried && !asked.length && detail.trim().length < 5;
  const send = () => {
    setTried(true);
    if (!asked.length && detail.trim().length < 5) {
      haptic.error();
      return;
    }
    if (!onHandoff({ asked, detail: detail.trim(), device: device() })) return;
    haptic.success();
    reset();
    setSending(false);
    setDetail("");
    setTried(false);
  };

  if (sending)
    return (
      <View>
        <Muted size={14} style={{ marginTop: 4 }}>
          {asked.length ? "VyapaarMate support gets this chat with Mitra's answers and replies in Help" : "A person from VyapaarMate support replies in Help"}
        </Muted>
        <Field
          label={asked.length ? "Anything to add (optional)" : "What do you need help with"}
          value={detail}
          onChangeText={setDetail}
          multiline
          rows={3}
          maxLength={1000}
          invalid={detailBad}
          autoFocus
          style={{ marginTop: 12 }}
        />
        {detailBad ? <ErrorText style={{ marginTop: 4 }}>Write a few words about what you need</ErrorText> : null}
        <Muted size={13} style={{ marginTop: 8 }}>
          Support also gets this app&apos;s version and your phone&apos;s system, nothing personal
        </Muted>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          <Button size="md" haptic="none" onPress={send} style={{ flex: 1 }}>
            Send to support
          </Button>
          <Button size="md" tone="out" onPress={() => setSending(false)} style={{ flex: 1 }}>
            Back to Mitra
          </Button>
        </View>
      </View>
    );

  return (
    <View>
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} style={{ maxHeight: 360, marginTop: 12 }} contentContainerStyle={{ gap: 8 }} accessibilityLiveRegion="polite">
        {lines.map((line, i) =>
          line.from === "me" ? (
            <Arrive key={i} from="fade" style={{ alignSelf: "flex-end", maxWidth: "85%" }}>
              <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: color.ink }}>
                <Text size={15} color={color.paper}>
                  {line.text}
                </Text>
              </View>
            </Arrive>
          ) : (
            <Arrive key={i} from="fade" style={{ alignSelf: "flex-start", maxWidth: "88%" }}>
              <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: color.counter }}>
                <Text size={12} weight={600} color={color.leaf}>
                  Mitra
                </Text>
                {line.text ? <Text size={15}>{line.text}</Text> : null}
                {line.reply?.href ? (
                  <Text size={14} style={{ marginTop: 4 }}>
                    <Act size={14} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}${line.reply!.href}`)}>
                      {line.reply.link ?? "Read the guide"}
                    </Act>
                  </Text>
                ) : null}
                {line.reply?.note && line.reply.handoff !== "none" ? (
                  <Text size={14} style={{ marginTop: line.text ? 8 : 0 }}>
                    {line.reply.note}
                  </Text>
                ) : null}
                {line.reply && line.reply === last && line.reply.handoff !== "none" ? (
                  <Button size="sm" tone={line.reply.handoff === "now" ? "signal" : "out"} onPress={() => setSending(true)} style={{ marginTop: 8, alignSelf: "flex-start" }}>
                    Send to a person
                  </Button>
                ) : null}
              </View>
            </Arrive>
          )
        )}
      </ScrollView>
      {lines.length === 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {starters(asker).map((s) => (
            <Button key={s} size="sm" tone="out" onPress={() => submit(s)}>
              {s}
            </Button>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
        <Field value={draft} onChangeText={setDraft} maxLength={300} placeholder="Ask Mitra" accessibilityLabel="Your question" returnKeyType="send" onSubmitEditing={() => submit()} style={{ flex: 1 }} />
        <Button onPress={() => submit()}>Send</Button>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8, alignItems: "center" }}>
        <Muted size={13}>Mitra answers from VyapaarMate&apos;s help, in English for now</Muted>
        <Act size={13} onPress={() => setSending(true)}>
          Talk to a person
        </Act>
      </View>
    </View>
  );
}

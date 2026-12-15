import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, View, type TextInput } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type Animated from "react-native-reanimated";
import { KeyboardChatScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Arrive, Chip, color, Field, font, haptic, Icon, IconButton, Muted, radius, Screen, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { API_URL, SYNC_MODE } from "@/sync";
import { ApiError } from "@/sync/account";
import { askMitra } from "@/sync/mitra";
import { routes } from "@/routes";
import { FALLBACK, reply, SPOKEN, SUGGESTED, suggestions, welcome, type Answer } from "@/screens/mitra/ask";
import { Bars, MitraChip, MitraHead, useMitraData } from "@/screens/mitra/parts";
import { speakTelugu } from "@/screens/mitra/speak";

interface Turn {
  id: number;
  q: string;
  spoken: boolean;
  answer: Answer;
  words: string[];
  shown: number;
  /** Waiting for Mitra's answer from the server. */
  pending?: boolean;
  /** A message about Mitra itself (a limit reached), not an answer about the shop. */
  notice?: boolean;
  /** Mitra's own reply to small talk (hello, thanks), with nothing about the shop in it. */
  chat?: boolean;
}

/** Messages the server or the phone says as they are: a plan limit, Mitra switched off, no internet. */
const SAID = new Set([0, 429, 503]);

const WORD_MS = 45;
/** A question about VyapaarMate itself, answered from VyapaarMate's help, beside the business's own questions. */
const APP_QUESTION = "How do customers pay me online?";

/**
 * AI2 Ask: questions about the shop. The shared engine answers small talk and the shop's numbers on
 * this phone from its own records (screens/mitra/ask.ts, the same as the website): exact counts and
 * money, forecasts as ranges. A question that needs thinking, or that it doesn't place, goes to the
 * server (server/mitra), which answers from
 * the shop's records and VyapaarMate's help with a language model. The question field rides above
 * the keyboard; answers arrive word by word (all at once with Reduce Motion); suggested questions
 * for the business's kind sit under the thread.
 */
export default function MitraAsk() {
  const { ready, scope } = useMitraData();
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const seq = useRef(0);
  const list = useRef<Animated.ScrollView>(null);
  const input = useRef<TextInput>(null);
  const streaming = thread.some((t) => !t.pending && t.shown < t.words.length);
  const busy = streaming || thread.some((t) => t.pending);

  // The answer types itself out, a word at a time.
  useEffect(() => {
    if (!streaming) return;
    const t = setTimeout(
      () =>
        setThread((all) =>
          all.map((x) => {
            if (x.pending || x.shown >= x.words.length) return x;
            const shown = reduce ? x.words.length : x.shown + 1;
            if (shown >= x.words.length) AccessibilityInfo.announceForAccessibility(x.answer.text);
            return { ...x, shown };
          })
        ),
      reduce ? 0 : WORD_MS
    );
    return () => clearTimeout(t);
  }, [thread, streaming, reduce]);

  const listenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (listenTimer.current) clearTimeout(listenTimer.current);
  }, []);

  const send = (text: string, spoken = false) => {
    const q = text.trim();
    if (!q) {
      toast("Type a question first, or tap the microphone", { tone: "info" });
      return;
    }
    if (busy || !scope) return;
    haptic.tap();
    setDraft("");
    const id = ++seq.current;
    const answered = thread.filter((t) => !t.notice && !t.pending && !t.chat);
    const prior = answered[answered.length - 1];
    const r = reply(q, scope, { remote: SYNC_MODE !== "demo", last: prior ? { topic: prior.answer.intent, answer: prior.answer.text } : null });
    // Small talk and questions about the shop's numbers are answered here, with no network and no limit.
    if (r.by === "phone") {
      setThread((all) => [...all, { id, q, spoken, answer: r.answer, chat: r.chat, words: r.answer.text.split(" "), shown: 0 }]);
      return;
    }
    const settle = (a: Answer, notice = false) =>
      setThread((all) => all.map((x) => (x.id === id ? { ...x, answer: a, words: a.text.split(" "), shown: notice ? a.text.split(" ").length : 0, pending: false, notice } : x)));
    const history = answered.map((t) => ({ q: t.q, a: t.answer.text }));
    setThread((all) => [...all, { id, q, spoken, answer: { intent: null, title: "", text: "", basis: "" }, words: [], shown: 0, pending: true }]);
    askMitra(q, history)
      .then((res) => settle({ intent: null, title: "", text: res.answer, basis: res.basis }))
      .catch((e: unknown) => {
        // The numbers answer when there is one; otherwise a limit or an outage said as it is, or what Mitra can always answer.
        if (r.fallback) return settle(r.fallback);
        const status = e instanceof ApiError ? e.status : 0;
        settle({ intent: null, title: "", text: SAID.has(status) && e instanceof Error ? e.message : FALLBACK, basis: "" }, true);
      });
  };

  const voice = () => {
    if (listening) {
      if (listenTimer.current) clearTimeout(listenTimer.current);
      setListening(false);
      return;
    }
    if (SYNC_MODE !== "demo") {
      // Speech to text needs a speech module this app doesn't have yet; the keyboard's own microphone works in every language.
      toast("Tap the microphone on your keyboard to speak your question", { tone: "info" });
      input.current?.focus();
      return;
    }
    haptic.select();
    setListening(true);
    // The demo hears the website's sample question, as the website does.
    listenTimer.current = setTimeout(() => {
      setListening(false);
      send(SPOKEN.q, true);
    }, 1800);
  };

  const dock = (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <Field
        ref={input}
        style={{ flex: 1 }}
        boxStyle={{ backgroundColor: color.counter, borderColor: color.counter, height: 52 }}
        height={52}
        placeholder={listening ? "Listening…" : "Ask about your shop"}
        accessibilityLabel="Ask about your shop"
        value={draft}
        onChangeText={setDraft}
        returnKeyType="send"
        onSubmitEditing={() => send(draft)}
        post={draft.trim() ? <IconButton name="share" label="Send" color={color.leaf} size={20} onPress={() => send(draft)} style={{ marginRight: -8 }} /> : undefined}
        testID="ask-input"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? "Stop listening" : "Speak"}
        accessibilityState={{ selected: listening }}
        onPress={voice}
        style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: listening ? color.ink : pressed ? color.signalPressed : color.signal })}
      >
        <Icon name="mic" size={24} color={listening ? color.signal : color.ink} />
      </Pressable>
    </View>
  );

  const opened = Math.max(24, insets.bottom + 8) - 12;
  return (
    <Screen pad={[48, 16, 0]} scroll={false} dock={dock}>
      <MitraHead title="Mitra" backTo={routes.business.mitra.today as string} right={<MitraChip>Your shop only</MitraChip>} />
      <Muted size={12} lh={1.4}>
        Questions about your numbers and about using VyapaarMate are answered on this phone, any time. Other questions: Free 10 a month, Growth 100, Pro 30 a day.
      </Muted>
      {!ready ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          <Skeleton w="70%" h={56} r={16} style={{ alignSelf: "flex-end" }} />
          <Skeleton w="85%" h={120} r={16} />
        </View>
      ) : (
        <KeyboardChatScrollView
          ref={list}
          offset={opened + Math.max(24, insets.bottom)}
          keyboardLiftBehavior="whenAtEnd"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}
          onContentSizeChange={() => {
            if (thread.length) list.current?.scrollToEnd({ animated: !reduce });
          }}
        >
          {scope ? (
            <View
              style={{ alignSelf: "flex-start", maxWidth: 332, marginBottom: 12, backgroundColor: color.counter, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4, paddingVertical: 12, paddingHorizontal: 16 }}
            >
              <Text size={15} lh={1.45}>
                {welcome(scope, "en")}
              </Text>
            </View>
          ) : null}
          <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
            {thread.map((t) => (
              <Arrive key={t.id} from="fade" style={{ gap: 12 }}>
                <Question turn={t} />
                <AnswerBubble turn={t} />
              </Arrive>
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {(SYNC_MODE === "demo" ? SUGGESTED : [...suggestions(scope?.world.shops[scope.shopId]?.kind), APP_QUESTION]).map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => send(q)} disabled={busy} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <Chip height={32}>{q}</Chip>
              </Pressable>
            ))}
          </View>
        </KeyboardChatScrollView>
      )}
    </Screen>
  );
}

function Question({ turn }: { turn: Turn }) {
  return (
    <View style={{ alignSelf: "flex-end", maxWidth: 272, backgroundColor: color.ink, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 4, paddingVertical: 12, paddingHorizontal: 12 }}>
      {turn.spoken && (
        <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
          <Icon name="mic" size={12} color={color.nightMuted} />
          <Text size={12} color={color.nightMuted}>
            Spoken, 0:03
          </Text>
        </View>
      )}
      <Text size={16} weight={500} color={color.paper} style={turn.spoken ? { fontFamily: font.te } : undefined}>
        {turn.q}
      </Text>
      {turn.spoken && (
        <Text size={12} color={color.nightMuted} style={{ marginTop: 4 }}>
          {SPOKEN.en}
        </Text>
      )}
    </View>
  );
}

function AnswerBubble({ turn }: { turn: Turn }) {
  const done = !turn.pending && turn.shown >= turn.words.length;
  const a = turn.answer;
  return (
    <View
      accessibilityState={{ busy: !done }}
      style={{ alignSelf: "flex-start", maxWidth: 332, backgroundColor: color.counter, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4, paddingVertical: 12, paddingHorizontal: 16 }}
    >
      {a.title ? (
        <Muted size={12} lh={1.4} style={{ marginBottom: 4 }}>
          {a.title}
        </Muted>
      ) : null}
      {a.local ? (
        <Text size={17} weight={500} lh={1.4} style={{ marginBottom: 4, fontFamily: /[\u0900-\u097F]/.test(a.local) ? font.hi : font.te }}>
          {a.local}
        </Text>
      ) : null}
      <Text size={15} lh={1.45}>
        {turn.words.slice(0, turn.shown).join(" ")}
        {!done ? <Text color={color.smoke}> ▍</Text> : null}
      </Text>
      {done && a.chart && a.chart.length > 1 ? (
        <View style={{ marginTop: 12 }}>
          <Bars
            height={60}
            gap={4}
            labelSize={11}
            radiusTop={4}
            bars={a.chart.map((c) => ({ label: c.label, value: c.value, tone: c.low ? "alert" : "ink" }))}
            accessibilityLabel={`Sales by day. Red days were well under the week's average.`}
          />
        </View>
      ) : null}
      {done && a.basis ? (
        <Muted size={12} lh={1.4} style={{ marginTop: 8 }}>
          {a.basis}
        </Muted>
      ) : null}
      {done && a.help && (a.help.href || a.help.person) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {a.help.href ? (
            <Pressable accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}${a.help!.href}`)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Chip height={32}>{a.help.link ?? "Read the guide"}</Chip>
            </Pressable>
          ) : null}
          {a.help.person ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(routes.business.help)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Chip height={32}>Open Help</Chip>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {done && a.telugu ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Listen in Telugu" onPress={() => speakTelugu(a.telugu ?? "")} style={({ pressed }) => ({ marginTop: 8, alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}>
          <View style={{ flexDirection: "row", gap: 4, alignItems: "center", height: 28, paddingHorizontal: 12, borderRadius: radius.round, backgroundColor: color.paper }}>
            <Icon name="speaker" size={14} />
            <Text size={13} lh={1} style={{ fontFamily: font.te }}>
              తెలుగులో వినండి
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

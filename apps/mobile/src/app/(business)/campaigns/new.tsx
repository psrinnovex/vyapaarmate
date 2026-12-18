import { useRef, useState } from "react";
import { Linking, Pressable, View, type TextInput } from "react-native";
import { kolkataTime, OFFER_FOOTER, offerIntro, quietHours } from "@shared/sync/campaigns";
import { waShare } from "@shared/whatsapp";
import { Button, color, ErrorText, Field, Headline, haptic, Muted, Panel, radius, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { SYNC_MODE, useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Choices, KeyValue, LeaveSheet, TitleBar, goBack, useLeaveGuard } from "@/screens/business/parts";
import { addDays, audiences, campaignErrors, clock12, isoLabel, nextSaturday, shopRows, todayIso } from "@/screens/business/ops";

const TIMES = Array.from({ length: 28 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const demo = SYNC_MODE === "demo";
type Audience = "everyone" | "regulars" | "away";

/**
 * B35 New campaign (phone layout), as on the website: name, the owner's offer in VyapaarMate's
 * approved offer template, who gets it (only customers who agreed to offers), when, and a live
 * WhatsApp preview. campaign.send queues it on the server, now or at the chosen time.
 */
export default function CampaignEditor() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const shop = shopId ? world.shops[shopId] : undefined;
  if (!ready || !shop) {
    return (
      <Screen pad={[48, 16, 0]}>
        <TitleBar title="New campaign" backTo={routes.business.campaigns as string} />
        <Skeleton h={48} style={{ marginTop: 8 }} />
        <Skeleton h={96} style={{ marginTop: 16 }} />
        <Skeleton h={160} r={14} style={{ marginTop: 16 }} />
      </Screen>
    );
  }
  return <CampaignForm shopName={shop.name} />;
}

function CampaignForm({ shopName }: { shopName: string }) {
  const shopId = useBusinessId();
  const { world } = useSnapshot();
  const client = useClient();
  const now = useClock(60_000);
  // A real shop writes its own offer; only the demo starts with Sri Sai Tiffins' sample one.
  const [initial] = useState(() => ({
    name: demo ? "Saturday breakfast offer" : "New offer",
    words: demo ? "Dosa Saturday: 15% off orders over ₹200 before 10 am. Use code SAT15." : "",
    audience: "everyone" as Audience,
    day: nextSaturday(Date.now()),
    time: "07:30",
  }));
  const [v, setV] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [picker, setPicker] = useState<"day" | "time" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const wordsRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);

  const a = audiences(shopId ? shopRows(world, shopId).customers : [], now);
  const group = v.audience === "regulars" ? a.regulars : v.audience === "away" ? a.away : a.everyone;
  const errors = campaignErrors(v, todayIso(now));
  const sendAt = kolkataTime(v.day, v.time);
  const whenText = `${isoLabel(v.day, true)}, ${clock12(v.time)}`;
  const changed = (Object.keys(initial) as (keyof typeof initial)[]).filter((k) => v[k] !== initial[k]).length;
  const guard = useLeaveGuard(changed > 0 && !confirm);
  const days = Array.from({ length: 30 }, (_, i) => addDays(todayIso(now), i));

  const ask = () => {
    setSubmitted(true);
    if (errors.name || errors.words || errors.day || errors.time) {
      haptic.error();
      if (errors.name) nameRef.current?.focus();
      else if (errors.words) wordsRef.current?.focus();
      return;
    }
    if (!group.length) return;
    setConfirm(true);
  };

  const finish = (sendNow: boolean) => {
    if (!shopId) return;
    const result = client.mutate("campaign.send", { shopId, name: v.name.trim(), audience: v.audience, text: v.words.trim(), sendAt: sendNow ? null : sendAt });
    if (!result.ok) {
      haptic.error();
      return toast(result.error, { tone: "bad" });
    }
    setConfirm(false);
    haptic.success();
    toast(sendNow ? `Sending to ${group.length} customers, each one's progress shows on Campaigns` : `Scheduled for ${whenText}, you can cancel it until then`, { tone: "ok", ms: 4500 });
    goBack(routes.business.campaigns as string);
  };

  const sendTest = () => {
    // The owner sees the message in WhatsApp, written, and sends it to themselves
    if (!v.words.trim()) return toast("Write your offer first", { tone: "info" });
    Linking.openURL(waShare(`${offerIntro(shopName)}\n\n${v.words.trim()}\n\n${OFFER_FOOTER}`)).catch(() => toast("WhatsApp didn't open on this phone", { tone: "bad" }));
  };

  const box = (label: string, value: string, onPress: () => void, error?: string) => (
    <View style={{ flex: 1, gap: 8 }}>
      <Text size={15} weight={600} lh={1.4}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}. Change`}
        onPress={onPress}
        style={{
          minHeight: 48,
          borderRadius: radius.control,
          borderWidth: error ? 2 : 1,
          borderColor: error ? color.alert : color.rule,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text style={{ flex: 1 }}>{value}</Text>
      </Pressable>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );

  const AUDIENCES: { value: Audience; title: string; sub: string }[] = [
    { value: "everyone", title: "Everyone who agreed to offers", sub: `${a.everyone.length} customers` },
    { value: "regulars", title: "Regulars: 5+ orders", sub: `${a.regulars.length} customers` },
    { value: "away", title: "Not seen in 3 weeks", sub: a.away.length ? `${a.away.length} customers` : "No one right now: everyone came in lately" },
  ];

  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <>
          <Button size="lg" full haptic="none" disabled={!group.length} onPress={ask}>
            Schedule campaign
          </Button>
          <Button size="md" full tone="out" onPress={sendTest}>
            Send me a test
          </Button>
        </>
      }
    >
      <TitleBar title="New campaign" backTo={routes.business.campaigns as string} onBack={() => guard.ask() || goBack(routes.business.campaigns as string)} />
      <Field
        ref={nameRef}
        label="Name (only you see it)"
        value={v.name}
        onChangeText={(name) => setV({ ...v, name })}
        error={submitted ? errors.name : undefined}
        autoComplete="off"
        next={wordsRef}
        style={{ marginTop: 8 }}
      />
      <Field
        ref={wordsRef}
        label="Your offer"
        value={v.words}
        onChangeText={(words) => setV({ ...v, words })}
        multiline
        rows={3}
        maxLength={300}
        error={submitted ? errors.words : undefined}
        hint={`${v.words.length} of 300 characters, sent in VyapaarMate's offer template approved by Meta`}
        style={{ marginTop: 16 }}
      />
      <Text weight={700} style={{ marginTop: 16 }}>
        Who gets it
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Who gets it" style={{ gap: 8, marginTop: 8 }}>
        {AUDIENCES.map((o) => {
          const on = v.audience === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                haptic.select();
                setV({ ...v, audience: o.value });
              }}
              style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 16, borderRadius: radius.card, borderWidth: on ? 2 : 1, borderColor: on ? color.ink : color.rule }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? color.ink : color.smoke, alignItems: "center", justifyContent: "center" }}>
                {on && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color.ink }} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text weight={on ? 700 : 500}>{o.title}</Text>
                <Muted size={14}>{o.sub}</Muted>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: 12 }}>
        {box("Send on", isoLabel(v.day, true), () => setPicker("day"), submitted ? errors.day : undefined)}
        {box("At", clock12(v.time), () => setPicker("time"), submitted ? errors.time : undefined)}
      </View>

      <Headline size={20} style={{ marginTop: 20 }}>
        Preview
      </Headline>
      <View style={{ backgroundColor: "#ECE5DD", borderRadius: 18, padding: 16, marginTop: 8 }} accessibilityLiveRegion="polite">
        <View
          style={{
            backgroundColor: color.paper,
            borderTopLeftRadius: 4,
            borderTopRightRadius: 14,
            borderBottomLeftRadius: 14,
            borderBottomRightRadius: 14,
            paddingVertical: 12,
            paddingHorizontal: 16,
            maxWidth: 320,
          }}
        >
          <Text size={15} lh={1.45}>
            {offerIntro(shopName)}
          </Text>
          {v.words.trim() ? (
            <Text size={15} lh={1.45} style={{ marginTop: 12 }}>
              {v.words.trim()}
            </Text>
          ) : (
            <Muted size={15} style={{ marginTop: 12 }}>
              Your offer appears here
            </Muted>
          )}
          <Text size={15} lh={1.45} style={{ marginTop: 12 }}>
            {OFFER_FOOTER}
          </Text>
        </View>
      </View>
      <Panel style={{ padding: 16, marginTop: 12, marginBottom: 8 }}>
        <KeyValue k="Messages">{String(group.length)}</KeyValue>
        <KeyValue k="Stop requests so far">{`${a.stopped}, never included`}</KeyValue>
      </Panel>
      {!group.length && <Muted size={14}>No one in this group has agreed to offers</Muted>}

      <Sheet open={picker !== null} onClose={() => setPicker(null)} label="Choose" title={picker === "day" ? "Send on" : "At"}>
        <Choices
          items={picker === "day" ? days.map((d) => isoLabel(d, true)) : TIMES.map(clock12)}
          index={picker === "day" ? days.indexOf(v.day) : TIMES.indexOf(v.time)}
          onPick={(i) => {
            if (picker === "day") setV({ ...v, day: days[i] });
            else setV({ ...v, time: TIMES[i] });
            setPicker(null);
          }}
        />
      </Sheet>
      <Sheet open={confirm} onClose={() => setConfirm(false)} label="Confirm campaign" title={`Send to ${group.length} customers?`}>
        <Text size={15} style={{ marginTop: 8 }}>
          Only people who agreed to offers get it, and anyone who replies STOP before it goes is left out
        </Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button size="lg" full haptic="none" onPress={() => finish(false)}>
            {`Schedule for ${whenText}`}
          </Button>
          <Button size="md" full tone="out" haptic="none" disabled={quietHours(now)} onPress={() => finish(true)}>
            {quietHours(now) ? "Send now works between 7 am and 9 pm" : "Send now instead"}
          </Button>
          <Button size="md" full tone="ghost" onPress={() => setConfirm(false)}>
            Keep editing
          </Button>
        </View>
      </Sheet>
      <LeaveSheet
        open={guard.asking}
        count={changed}
        onClose={guard.close}
        onSave={() => {
          guard.close();
          ask();
        }}
        onLeave={() => {
          guard.close();
          goBack(routes.business.campaigns as string);
        }}
      />
    </Screen>
  );
}

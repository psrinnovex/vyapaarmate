import { useRef, useState } from "react";
import { Linking, Pressable, View, type TextInput } from "react-native";
import { inr } from "@shared/sync/format";
import { waShare } from "@shared/whatsapp";
import { Button, Chip, color, ErrorText, Field, Headline, haptic, Muted, Panel, radius, Screen, Sheet, Skeleton, Text, toast } from "@/ui";
import { SYNC_MODE, useAccount, useBusinessId, useClient, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Choices, KeyValue, LeaveSheet, TitleBar, goBack, useLeaveGuard } from "@/screens/business/parts";
import { addDays, audiences, campaignErrors, clock12, isoLabel, nextSaturday, PER_MESSAGE, shopRows, todayIso } from "@/screens/business/ops";
import { DEMO_CAMPAIGNS, readOps, setOps, type Campaign } from "@/screens/business/ops-store";

const TEMPLATES = ["Weekend offer, approved by Meta on 22 Nov", "We miss you, approved by Meta on 3 Nov", "New evening menu, waiting for Meta"];
const TIMES = Array.from({ length: 28 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const demo = SYNC_MODE === "demo";
type Audience = "everyone" | "regulars" | "away";

/**
 * B35 New campaign (phone layout): name, an approved template with the owner's words, who gets it
 * (only customers who agreed to offers), when, a live WhatsApp preview and Meta's cost. Schedule
 * keeps it on this phone, as on the website; Send now sends each message with message.remind.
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
  const { account } = useAccount();
  const client = useClient();
  const now = useClock(60_000);
  // A real shop writes its own offer; only the demo starts with Sri Sai Tiffins' sample one.
  const [initial] = useState(() => ({
    name: demo ? "Saturday breakfast offer" : "New offer",
    template: 0,
    words: demo ? `Dosa Saturday at ${shopName}: 15% off orders over ₹200 before 10 am. Use code SAT15.` : "",
    audience: "everyone" as Audience,
    day: nextSaturday(Date.now()),
    time: "07:30",
  }));
  const [v, setV] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [picker, setPicker] = useState<"template" | "day" | "time" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const wordsRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);

  const a = audiences(shopId ? shopRows(world, shopId).customers : [], now);
  const group = v.audience === "regulars" ? a.regulars : v.audience === "away" ? a.away : a.everyone;
  const cost = group.length * PER_MESSAGE;
  const template = TEMPLATES[v.template];
  const errors = campaignErrors({ ...v, template }, todayIso(now));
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
    let sent = 0;
    if (sendNow) for (const c of group) if (client.mutate("message.remind", { shopId, customerId: c.id, text: v.words.trim() }).ok) sent++;
    const row: Campaign = {
      id: `c${Date.now()}`,
      name: v.name.trim(),
      to: v.audience === "regulars" ? "regulars, 5+ orders" : v.audience === "away" ? "not seen in 3 weeks" : "who agreed to offers",
      count: group.length,
      when: sendNow ? "Now" : `${isoLabel(v.day)}, ${clock12(v.time)}`,
      cost: `${sendNow ? "" : "About "}${inr(cost)} + GST`,
      status: sendNow ? "sent" : "scheduled",
      costPaise: cost,
      at: Date.now(),
    };
    const before = readOps(shopId).campaigns ?? (demo ? DEMO_CAMPAIGNS : []);
    setOps(shopId, () => ({ campaigns: [row, ...before] }));
    setConfirm(false);
    haptic.success();
    if (!demo) toast(`Queued for ${sent} customers, WhatsApp settings shows any that need sending from your phone`, { tone: "ok", ms: 4500 });
    else toast(sendNow ? `Sent to ${sent} customers. Demo: nothing left this phone.` : `Scheduled for ${whenText}. You can cancel it until then.`, { tone: "ok", ms: 4500 });
    goBack(routes.business.campaigns as string);
  };

  const sendTest = () => {
    const to = account?.phone ? `+91 ${account.phone.slice(0, 5)} ${account.phone.slice(5)}` : "your WhatsApp";
    if (demo) return toast(`Test sent to your WhatsApp, ${to} (demo)`, { tone: "ok" });
    // A real shop sees the message in WhatsApp, written, and sends it to itself
    if (!v.words.trim()) return toast("Write your words first", { tone: "info" });
    Linking.openURL(waShare(`${shopName}\n${v.words.trim()}\nReply STOP to stop offers from this shop.`)).catch(() => toast("WhatsApp didn't open on this phone", { tone: "bad" }));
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
            {demo ? "Schedule campaign" : "Send campaign"}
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
      <View style={{ marginTop: 16 }}>
        {box("Message template", template, () => setPicker("template"))}
        {template.includes("waiting") ? (
          <Text size={14} color={color.pending} style={{ marginTop: 8 }}>
            Meta hasn&apos;t approved this one yet; it can&apos;t be sent
          </Text>
        ) : (
          <View style={{ flexDirection: "row", marginTop: 8 }}>
            <Chip tone="ok" height={24} size={12}>
              Approved
            </Chip>
          </View>
        )}
      </View>
      <Field
        ref={wordsRef}
        label="Your words in the template"
        value={v.words}
        onChangeText={(words) => setV({ ...v, words })}
        multiline
        rows={3}
        maxLength={300}
        error={submitted ? errors.words : undefined}
        hint={`${v.words.length} of 300 characters`}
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
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: 12, display: demo ? "flex" : "none" }}>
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
          <Text size={15} weight={700}>
            {shopName}
          </Text>
          {v.words.trim() ? (
            <Text size={15} lh={1.45}>
              {v.words.trim()}
            </Text>
          ) : (
            <Muted size={15}>Your words appear here.</Muted>
          )}
          <Text size={15} color={color.info} style={{ textDecorationLine: "underline" }} onPress={() => toast("In WhatsApp this opens your shop page", { tone: "info" })}>
            Order now
          </Text>
          <Muted size={12} style={{ marginTop: 8 }}>
            Reply STOP to stop offers from this shop.
          </Muted>
        </View>
      </View>
      <Panel style={{ padding: 16, marginTop: 12, marginBottom: 8 }}>
        <KeyValue k="Messages">{String(group.length)}</KeyValue>
        <KeyValue k="Estimated cost">{`${inr(cost)} + GST, billed by Meta`}</KeyValue>
        <KeyValue k="Stop requests so far">{`${a.stopped}, never included`}</KeyValue>
      </Panel>
      {!group.length && <Muted size={14}>No one in this group has agreed to offers.</Muted>}

      <Sheet open={picker !== null} onClose={() => setPicker(null)} label="Choose" title={picker === "template" ? "Message template" : picker === "day" ? "Send on" : "At"}>
        <Choices
          items={picker === "template" ? TEMPLATES : picker === "day" ? days.map((d) => isoLabel(d, true)) : TIMES.map(clock12)}
          index={picker === "template" ? v.template : picker === "day" ? days.indexOf(v.day) : TIMES.indexOf(v.time)}
          onPick={(i) => {
            if (picker === "template") setV({ ...v, template: i });
            else if (picker === "day") setV({ ...v, day: days[i] });
            else setV({ ...v, time: TIMES[i] });
            setPicker(null);
          }}
        />
      </Sheet>
      <Sheet open={confirm} onClose={() => setConfirm(false)} label="Confirm campaign" title={`Send to ${group.length} customers?`}>
        {demo ? (
          <Text size={15} style={{ marginTop: 8 }}>
            Only people who agreed to offers get it. About {inr(cost)} + GST, billed to you by Meta. Scheduled for{" "}
            <Text size={15} weight={700}>
              {whenText}
            </Text>
            .
          </Text>
        ) : (
          <Text size={15} style={{ marginTop: 8 }}>
            Only people who agreed to offers get it, about {inr(cost)} + GST, billed to you by Meta
          </Text>
        )}
        <View style={{ gap: 8, marginTop: 16 }}>
          {demo ? (
            <>
              <Button size="lg" full haptic="none" onPress={() => finish(false)}>
                {`Schedule for ${whenText}`}
              </Button>
              <Button size="md" full tone="out" haptic="none" onPress={() => finish(true)}>
                Send now instead
              </Button>
            </>
          ) : (
            <Button size="lg" full haptic="none" onPress={() => finish(true)}>
              Send now
            </Button>
          )}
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

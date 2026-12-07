import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { inr, time } from "@shared/sync/format";
import type { Order } from "@shared/sync/model";
import { arrive, Button, Card, color, Field, haptic, Headline, Muted, Num, Panel, Screen, Seg, Sheet, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, SYNC_MODE, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Stat, TitleBar } from "@/screens/business/parts";
import { ISSUE_KINDS, paymentIssues, upiRefPattern, waitingOrders, shopRows, type Issue } from "@/screens/business/ops";
import { setOps, useOps, type Check } from "@/screens/business/ops-store";
import { tapper, useReceive } from "@/screens/business/receive";

/**
 * B28 Payments to check: anything that doesn't add up between orders and money (UPI nobody
 * confirmed, refunds questioned), cleared one by one before closing the day. What was done is
 * kept on this phone, as the website keeps it in the browser.
 */
export default function PaymentsCheck() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(30_000);
  const reduce = useReduceMotion();
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<Issue | null>(null);
  const shop = shopId ? world.shops[shopId] : undefined;

  const issues = useMemo(() => (shopId ? paymentIssues(world, shopId, now, SYNC_MODE === "demo") : []), [world, shopId, now]);
  const openIssues = issues.filter((i) => !ops.checks[i.id]);
  const cleared = Object.entries(ops.checks).sort((a, b) => b[1].at - a[1].at);
  const pending = shopId ? waitingOrders(shopRows(world, shopId).orders, now) : [];

  const reopen = (id: string) =>
    shopId &&
    setOps(shopId, (s) => {
      const checks = { ...s.checks };
      delete checks[id];
      return { checks };
    });
  const clear = (issue: Issue, how: string) => {
    if (!shopId) return;
    const check: Check = { at: Date.now(), by: tapper(), how, who: issue.who, amount: issue.amount, kind: issue.kind };
    setOps(shopId, (s) => ({ checks: { ...s.checks, [issue.id]: check } }));
    setOpen(null);
    haptic.success();
    toast(`${issue.who}: ${how.charAt(0).toLowerCase()}${how.slice(1)}`, { tone: "ok", action: issue.kind === "wait" ? undefined : { label: "Undo", onPress: () => reopen(issue.id) } });
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleBar title="Payments to check" backTo={routes.business.money as string} />
      <Muted size={14} style={{ marginTop: 4 }}>
        Anything that doesn&apos;t add up between orders and money. Clear these before you close the day.
      </Muted>
      <Seg items={[`Open ${ready ? openIssues.length : ""}`.trim(), "Cleared"]} index={tab} onChange={setTab} label="Show" style={{ marginTop: 12 }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {ISSUE_KINDS.map(([kind, label]) => (
          <Stat key={kind} label={label} style={{ flexBasis: "47%", flexGrow: 1 }}>
            <Num size={28} lh={1.1}>
              {ready ? openIssues.filter((i) => i.kind === kind).length : "–"}
            </Num>
          </Stat>
        ))}
      </View>

      {!ready || !shop ? (
        <Skeleton h={112} r={14} style={{ marginTop: 16 }} />
      ) : tab === 0 ? (
        <LayoutAnimationConfig skipEntering>
          <View style={{ marginTop: 8 }}>
            {openIssues.map((issue) => (
              <Animated.View key={issue.id} entering={reduce ? undefined : arrive.fade} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
                <Card style={{ padding: 16, marginTop: 8 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <Text weight={600} numberOfLines={1} style={{ flex: 1 }}>
                      {issue.who}
                    </Text>
                    <Num size={18}>{inr(issue.amount)}</Num>
                  </View>
                  <Muted size={14} style={{ marginTop: 4 }}>
                    {issue.when}. {issue.what}
                  </Muted>
                  <Button size="sm" tone={issue.kind === "wait" ? "signal" : "out"} onPress={() => setOpen(issue)} style={{ marginTop: 12 }}>
                    {issue.action}
                  </Button>
                </Card>
              </Animated.View>
            ))}
            {!openIssues.length && <Muted style={{ marginTop: 16 }}>Nothing to check. Everything adds up.</Muted>}
          </View>
        </LayoutAnimationConfig>
      ) : (
        <View style={{ marginTop: 8 }}>
          {cleared.map(([id, c], i) => (
            <View key={id} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i === cleared.length - 1 ? 0 : 1, borderBottomColor: color.rule }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight={600}>
                  {c.who} {c.amount !== undefined ? <Num size={16}>{inr(c.amount)}</Num> : null}
                </Text>
                <Muted size={14}>
                  {c.how}. {time(c.at)}, {c.by}
                </Muted>
              </View>
              {c.kind !== "wait" && (
                <Button size="sm" tone="ghost" onPress={() => reopen(id)}>
                  Reopen
                </Button>
              )}
            </View>
          ))}
          {!cleared.length && <Muted style={{ marginTop: 8 }}>Nothing cleared yet today.</Muted>}
        </View>
      )}

      <Panel style={{ paddingVertical: 16, paddingHorizontal: 16, marginTop: 16 }}>
        <Text size={14} lh={1.5}>
          Money never comes to VyapaarMate. To check a UPI payment, open your bank or UPI business app and look for the reference number.
        </Text>
      </Panel>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open?.action ?? "Check payment"}>
        {open && <IssueSheet key={open.id} issue={open} pending={pending} onClear={clear} onClose={() => setOpen(null)} />}
      </Sheet>
    </Screen>
  );
}

function IssueSheet({ issue, pending, onClear, onClose }: { issue: Issue; pending: Order[]; onClear: (i: Issue, how: string) => void; onClose: () => void }) {
  const receive = useReceive();
  const [ref, setRef] = useState("");
  const [tried, setTried] = useState(false);
  const [pick, setPick] = useState(pending[0]?.id ?? "");
  const needRef = issue.kind === "refund" || issue.kind === "twice";
  const clean = ref.trim();
  const refErr = clean === "" ? (needRef ? "Add the 12-digit UPI reference of the refund" : "") : upiRefPattern.test(clean) ? "" : "A UPI reference has 12 digits";

  const head = (
    <>
      <Headline size={24}>{issue.action}</Headline>
      <Text style={{ marginTop: 8 }}>
        <Num size={20}>{inr(issue.amount)}</Num> {issue.who}
      </Text>
      <Muted size={14} style={{ marginTop: 4 }}>
        {issue.what}
      </Muted>
    </>
  );
  const submit = (then: () => void) => {
    setTried(true);
    if (refErr) {
      haptic.error();
      return;
    }
    then();
  };
  const refField = (label: string, onSubmit: () => void) => (
    <Field
      label={label}
      value={ref}
      onChangeText={(t) => setRef(t.replace(/\D/g, "").slice(0, 12))}
      keyboardType="number-pad"
      placeholder="12 digits"
      error={tried && refErr ? refErr : undefined}
      returnKeyType="done"
      onSubmitEditing={onSubmit}
      style={{ marginTop: 16 }}
    />
  );
  const markChecked = (
    <Button size="sm" tone="ghost" full onPress={() => onClear(issue, "Marked checked, no change")}>
      Mark checked
    </Button>
  );

  if (issue.kind === "wait" && issue.order) {
    const order = issue.order;
    const confirm = () => submit(() => receive(order, "UPI", clean || undefined) && onClear(issue, `Confirmed in the bank${clean ? `, ref ${clean}` : ""}`));
    return (
      <View>
        {head}
        <Text size={15} style={{ marginTop: 12 }}>
          Open your bank or UPI app. Is {inr(order.total)} from {order.customer} there?
        </Text>
        {refField("UPI reference (optional)", confirm)}
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button size="md" full haptic="none" onPress={confirm}>
            Yes, it&apos;s in my bank
          </Button>
          <Button size="md" full tone="out" onPress={onClose}>
            Not yet
          </Button>
        </View>
      </View>
    );
  }
  if (issue.kind === "orphan") {
    return (
      <View>
        {head}
        <Text size={15} style={{ marginTop: 12 }}>
          Choose the order this money was for. Orders still waiting for payment:
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Orders waiting for payment" style={{ marginTop: 8 }}>
          {pending.map((o) => (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: pick === o.id }}
              onPress={() => setPick(o.id)}
              style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.rule }}
            >
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color.ink, alignItems: "center", justifyContent: "center" }}>
                {pick === o.id && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.ink }} />}
              </View>
              <Text style={{ flex: 1 }}>
                #{o.token} {o.customer}
              </Text>
              <Num size={16}>{inr(o.total)}</Num>
            </Pressable>
          ))}
          {!pending.length && <Muted>No order is waiting for payment right now.</Muted>}
        </View>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button
            size="md"
            full
            haptic="none"
            disabled={!pick}
            onPress={() => {
              const order = pending.find((o) => o.id === pick);
              if (order && receive(order, "UPI", issue.ref)) onClear(issue, `Matched to #${order.token}`);
            }}
          >
            Match to this order
          </Button>
          <Button size="md" full tone="out" onPress={() => onClear(issue, "Not ours, refund sent")}>
            Not ours, I refunded it
          </Button>
          {markChecked}
        </View>
      </View>
    );
  }
  const save = () => submit(() => onClear(issue, issue.kind === "twice" ? `Refunded one, ref ${clean}` : `UPI ref ${clean} added`));
  return (
    <View>
      {head}
      <Text size={15} style={{ marginTop: 12 }}>
        {issue.kind === "twice"
          ? `Send ${inr(issue.amount)} back to ${issue.who.split(",")[0]} from your UPI app, then add the refund's reference here.`
          : "Find the refund in your UPI app and add its reference, so the customer can trace it."}
      </Text>
      {refField(issue.kind === "twice" ? "Refund UPI reference" : "UPI reference", save)}
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button size="md" full onPress={save}>
          {issue.kind === "twice" ? "Refund sent" : "Save reference"}
        </Button>
        {markChecked}
      </View>
    </View>
  );
}

import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { count, inr } from "@shared/sync/format";
import { istDay } from "@shared/sync/model";
import { Act, Arrive, Button, Card, Chip, color, Headline, Muted, Night, Num, Panel, Screen, Seg, Sheet, Slip, Text, toast } from "@/ui";
import { SYNC_MODE, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Bullet } from "../join/parts";
import { dayMonth, priceFor } from "../join/logic";
import { PLAN_NAMES, planStore, type PlanState } from "../join/store";
import { goBack, TitleHead } from "../forms";
import { useShop } from "./board";

/**
 * B50 Plan and billing and B61 Cancel plan, as the website's screens/console/parts/plan-board.tsx.
 * Plan payment isn't live on the server yet: the plan is kept on the phone and paying is the
 * demo payment (B08), as on the website.
 */

const FOUNDING_END = Date.parse("2027-02-26T00:00:00+05:30");
const FOUNDING_START = Date.parse("2026-11-26T00:00:00+05:30");

function PlanHero({ plan, now }: { plan: PlanState; now: number }) {
  const founding = plan.current === "pro-founding";
  const left = Math.max(0, Math.ceil((FOUNDING_END - now) / 86_400_000));
  const used = Math.min(100, Math.max(2, Math.round(((now - FOUNDING_START) / (FOUNDING_END - FOUNDING_START)) * 100)));
  const price = plan.current === "growth" || plan.current === "pro" ? priceFor(plan.current, plan.cycle === "year" ? 1 : 0) : null;
  return (
    <Night style={{ padding: 16, marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Arrive key={plan.current} from="fade">
          <Headline size={26}>{PLAN_NAMES[plan.current]}</Headline>
        </Arrive>
        <Chip style={{ backgroundColor: color.signal }}>{founding ? "Founding 100" : plan.after === "free" ? "Ends soon" : "Active"}</Chip>
      </View>
      <Text size={15} style={{ marginTop: 4 }}>
        {founding ? (
          <>
            Free until <Text weight={600}>{plan.freeUntil}</Text>. No card on file, nothing will be charged.
          </>
        ) : price && plan.nextCharge ? (
          plan.after === "free" ? (
            <>
              Paid until <Text weight={600}>{dayMonth(plan.nextCharge)}</Text>, then Free. No more charges.
            </>
          ) : (
            <>
              {inr(price.total)} a {plan.cycle} by UPI AutoPay. Next charge on <Text weight={600}>{dayMonth(plan.nextCharge)}</Text>.
            </>
          )
        ) : (
          "100 orders a month, owner plus 1 counter screen"
        )}
      </Text>
      {founding && (
        <>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: color.nightRule, marginTop: 12, overflow: "hidden" }}>
            <View style={{ width: `${used}%`, height: 6, borderRadius: 3, backgroundColor: color.signal }} />
          </View>
          <Text size={13} color={color.nightMuted} style={{ marginTop: 8 }}>
            {`${left} days left. We remind you 30, 15 and 3 days before.${plan.after === "free" ? " Then you move to Free." : ""}`}
          </Text>
        </>
      )}
    </Night>
  );
}

function Usage({ label, value, of, fill }: { label: string; value: string; of: string; fill?: number }) {
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text size={14}>{label}</Text>
        <Text size={14}>
          <Num size={16}>{value}</Num> <Text muted>{of}</Text>
        </Text>
      </View>
      {fill !== undefined && (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: color.counter, marginTop: 4, overflow: "hidden" }}>
          <View style={{ width: `${fill}%`, height: 6, borderRadius: 3, backgroundColor: color.ink }} />
        </View>
      )}
    </View>
  );
}

/** B50 Plan and billing; `cancel` opens B61 over it (the plan-cancel route). */
export function PlanScreen({ cancel = false }: { cancel?: boolean }) {
  const plan = planStore.useValue();
  const now = useClock(60_000);
  const shop = useShop();
  const { world } = useSnapshot();
  const [cancelOpen, setCancelOpen] = useState(cancel);
  const demo = SYNC_MODE === "demo";
  // Real data: this month's orders from the shop's own rows; the rest of the usage needs the server.
  const monthOrders = useMemo(() => {
    if (!shop) return 0;
    const month = istDay(now).slice(0, 7);
    return Object.values(world.orders).filter((o) => o.shopId === shop.id && o.status !== "CANCELLED" && istDay(o.createdAt).startsWith(month)).length;
  }, [world.orders, shop, now]);
  const free = plan.after === "free";
  const limit = plan.current === "free" ? "of 100" : plan.current === "growth" ? "of 1,500" : "of unlimited";

  return (
    <Screen pad={[48, 16, 0]}>
      <TitleHead title="Plan and billing" back={routes.business.more} />
      <PlanHero plan={plan} now={now} />
      <Text weight={600} style={{ marginTop: 16 }}>
        This month
      </Text>
      <View style={{ gap: 12, marginTop: 8 }}>
        <Usage label="Orders" value={demo ? "1,284" : count(monthOrders)} of={limit} />
        {demo && (
          <>
            <Usage label="Staff phones" value="2" of="of 10" fill={20} />
            <Usage label="Counter screens" value="1" of="of 3" fill={33} />
            <Panel style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text size={14}>WhatsApp messages sent</Text>
                <Num size={16}>812</Num>
              </View>
              <Muted size={14}>About ₹94 this month, billed to you by Meta, not by us.</Muted>
            </Panel>
          </>
        )}
      </View>
      {plan.current === "pro-founding" && (
        <>
          <Text weight={600} style={{ marginTop: 16 }}>
            After 26 Feb
          </Text>
          <View style={{ gap: 8, marginTop: 8 }}>
            {(() => {
              const Keep = free ? Card : Slip;
              const Move = free ? Slip : Card;
              return (
                <>
                  <Keep onPress={() => router.push(routes.business.join.pay({ plan: "pro", from: "plan" }))} style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
                    <Text weight={600}>Keep Pro at ₹299 a month</Text>
                    <Muted size={14}>Locked for 12 months: ₹352.82 a month with GST, or ₹2,990 a year (₹3,528.20 with GST). Mitra keeps what it learned.</Muted>
                  </Keep>
                  <Move
                    role="button"
                    onPress={() => {
                      if (free) return;
                      planStore.set({ after: "free" });
                      toast(`You'll move to Free on ${plan.freeUntil}. Nothing changes until then.`, { tone: "ok", action: { label: "Undo", onPress: () => planStore.set({ after: "keep" }) } });
                    }}
                    accessibilityLabel={free ? "Move to Free, chosen" : "Move to Free"}
                    style={{ paddingVertical: 12, paddingHorizontal: 14 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text weight={600}>Move to Free</Text>
                      {free ? <Chip tone="ok">Chosen</Chip> : null}
                    </View>
                    <Muted size={14}>Happens by itself if you do nothing. Your data and link stay.</Muted>
                  </Move>
                </>
              );
            })()}
          </View>
        </>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16 }}>
        <Text size={14}>
          <Act onPress={() => router.push(routes.business.help)}>GST invoices</Act>
        </Text>
        <Text size={14}>
          <Act onPress={() => router.push(routes.business.settings.changePlan)}>Cancel or change plan</Act>
        </Text>
      </View>
      <CancelPlanSheet open={cancelOpen} onClose={() => (cancel ? goBack(routes.business.settings.plan) : setCancelOpen(false))} />
    </Screen>
  );
}

/** B61 Cancel plan: two taps, no calls. Moving to Free happens when the free period or the paid month ends. */
export function CancelPlanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const plan = planStore.useValue();
  const name = PLAN_NAMES[plan.current];
  const founding = plan.current === "pro-founding";
  const when = founding ? plan.freeUntil : plan.nextCharge ? dayMonth(plan.nextCharge) : "26 December";
  const done = (cancel: boolean) => {
    if (cancel) {
      const before = plan.after;
      planStore.set({ after: "free" });
      toast(`You move to Free on ${when}`, { tone: "ok", action: { label: "Undo", onPress: () => planStore.set({ after: before }) } });
    }
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} label="Cancel plan" title={`Cancel ${name}?`}>
      <Text>
        Two taps, no calls. You move to Free on <Text weight={600}>{when}</Text>, {founding ? "when your free period ends" : "when this month ends"}.{" "}
        {founding ? "Nothing is charged before then." : "No refund for the days left, and no more charges."}
      </Text>
      <Text weight={600} style={{ marginTop: 16 }}>
        What changes on Free
      </Text>
      <View style={{ gap: 4, marginTop: 4 }}>
        <Bullet>100 orders a month; after that, customers see &quot;ordering paused&quot;</Bullet>
        <Bullet>Staff phones stop working; the counter screen stays</Bullet>
        <Bullet>WhatsApp updates go from your phone by hand</Bullet>
      </View>
      {!founding && (
        <Panel style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 12 }}>
          <Text size={14} lh={1.5}>
            Your UPI AutoPay mandate is cancelled too. You&apos;ll get an email to confirm.
          </Text>
        </Panel>
      )}
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button tone="danger" size="lg" full onPress={() => done(true)}>
          {founding ? "Move to Free when it ends" : "Cancel at end of month"}
        </Button>
        <Button tone="out" size="lg" full onPress={() => done(false)}>
          {`Keep ${name}`}
        </Button>
      </View>
    </Sheet>
  );
}

/** B60 Change plan: the monthly or yearly switch; prices follow the choice. */
export function ChangePlanCards() {
  const plan = planStore.useValue();
  const [cycle, setCycle] = useState(0);
  const [cancel, setCancel] = useState(false);
  const growth = priceFor("growth", cycle);
  const per = cycle === 1 ? "a year" : "a month";
  const current = (key: "pro" | "growth" | "free") => (key === "pro" ? plan.current === "pro" || plan.current === "pro-founding" : plan.current === key);
  const chip = plan.current === "pro-founding" ? `Current, free till ${plan.freeUntil.replace(/ \d{4}$/, "")}` : "Current";
  const card = (key: "pro" | "growth" | "free", title: string, price: ReactNode, sub: string, action: string, go: () => void) => {
    const Box = current(key) ? Slip : Card;
    return (
      <Box key={key} style={{ padding: 16, marginTop: key === "pro" ? 12 : 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Headline size={22}>{title}</Headline>
          {current(key) ? <Chip tone="ok">{key === "pro" ? chip : "Current"}</Chip> : price}
        </View>
        <Muted size={14} style={{ marginTop: 4 }}>
          {sub}
        </Muted>
        {!current(key) && (
          <Button tone="out" size="sm" style={{ marginTop: 12 }} onPress={go}>
            {action}
          </Button>
        )}
      </Box>
    );
  };
  return (
    <>
      <Seg items={["Monthly", "Yearly, 2 months free"]} index={cycle} onChange={setCycle} label="Billing period" style={{ marginTop: 8 }} />
      {card("pro", "Pro", <Num size={22}>{inr(priceFor("pro", cycle).base)}</Num>, "Unlimited orders, 10 staff phones, Cashfree auto-confirm", "Move to Pro", () =>
        router.push(routes.business.join.pay({ plan: "pro", from: "plan", cycle: cycle ? "year" : undefined }))
      )}
      {card(
        "growth",
        "Growth",
        <Text>
          <Num size={22}>{inr(growth.base)}</Num>
          <Muted size={14}>{` ${per}`}</Muted>
        </Text>,
        "1,500 orders, 3 staff phones, the Mitra daily plan. You have 4 staff phones: pick 3 to keep. Price tests and the regulars list stop.",
        "Move to Growth",
        () => router.push(routes.business.join.pay({ plan: "growth", from: "plan", cycle: cycle ? "year" : undefined }))
      )}
      {card("free", "Free", <Num size={22}>₹0</Num>, "100 orders a month, owner plus 1 counter screen, Mitra weekly. Staff phones stop working.", "Move to Free", () => setCancel(true))}
      <CancelPlanSheet open={cancel} onClose={() => setCancel(false)} />
    </>
  );
}

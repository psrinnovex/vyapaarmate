import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { FOUNDING_PRO_MONTHLY, MONTHLY_PRICE, monthlyPrice, nextPricesLine, PLAN_NAMES, PLAN_RANK, type PaidPlan, type PlanId } from "@shared/billing/plans";
import { Act, Arrive, Button, Card, Chip, color, ErrorText, Field, Headline, Muted, Night, Num, Panel, Screen, Seg, Sheet, Slip, Text, toast } from "@/ui";
import { billing, billingDate, openPage, openPayment, useBillingSummary, type BillingSummary, type Quote } from "@/sync/billing";
import { usePlatform } from "@/sync";
import { routes } from "@/routes";
import { Bullet } from "../join/parts";
import { joinStore } from "../join/store";
import { goBack, TitleHead } from "../forms";

/**
 * B50, B60, B61 and B08 on real data (server/billing), as the website's plan-live.tsx: the plan,
 * renewal and AutoPay, changes, cancelling, GST invoices, and paying through the gateway's page.
 */

const withGst = (paise: number) => paise + Math.round(paise * 0.18);

function Loading({ error }: { error: string | null }) {
  return error ? (
    <Text color={color.alert} style={{ marginTop: 12 }}>
      {error}
    </Text>
  ) : (
    <Muted style={{ marginTop: 12 }}>Loading your plan</Muted>
  );
}

function Hero({ s }: { s: BillingSummary }) {
  const [now] = useState(() => Date.now());
  const trial = s.status === "trialing";
  const left = s.periodEnd ? Math.max(0, Math.ceil((s.periodEnd - now) / 86_400_000)) : 0;
  const used = s.periodStart && s.periodEnd ? Math.min(100, Math.max(2, Math.round(((now - s.periodStart) / (s.periodEnd - s.periodStart)) * 100))) : 0;
  const chip = trial ? (s.founding ? "Founding 100" : "On us") : s.status === "past_due" ? "Renew now" : s.cancelAtEnd ? `Ends ${billingDate(s.periodEnd)}` : "Active";
  const line =
    s.plan === "free"
      ? "100 orders a month, owner plus 1 counter screen"
      : trial
        ? `Free until ${billingDate(s.periodEnd)}. No card on file, nothing is charged.`
        : s.status === "past_due"
          ? `Ended on ${billingDate(s.periodEnd)}. Renew by ${billingDate(s.graceUntil)} to keep it.`
          : s.cancelAtEnd
            ? `Paid until ${billingDate(s.periodEnd)}, then Free. No more charges.`
            : s.renewal.method === "autopay" && s.renewal.mandate === "active" && s.renewal.next
              ? `${inr(s.renewal.next.total)} a ${s.renewal.next.cycle} by UPI AutoPay. Next charge on ${billingDate(s.renewal.next.at)}`
              : `Paid until ${billingDate(s.periodEnd)}. We remind you 7, 3 and 1 days before.`;
  return (
    <Night style={{ padding: 16, marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Arrive key={s.plan} from="fade">
          <Headline size={26}>{s.planName}</Headline>
        </Arrive>
        <Chip style={{ backgroundColor: s.status === "past_due" ? color.alertBg : color.signal }}>{chip}</Chip>
      </View>
      <Text size={15} style={{ marginTop: 4 }}>
        {line}
      </Text>
      {trial && (
        <>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: color.nightRule, marginTop: 12, overflow: "hidden" }}>
            <View style={{ width: `${used}%`, height: 6, borderRadius: 3, backgroundColor: color.signal }} />
          </View>
          <Text size={13} color={color.nightMuted} style={{ marginTop: 8 }}>
            {`${left} days left. We remind you 30, 15 and 3 days before.`}
          </Text>
        </>
      )}
      {s.payments.test ? (
        <Text size={13} color={color.nightMuted} style={{ marginTop: 8 }}>
          Payments are in test mode: no money moves
        </Text>
      ) : null}
    </Night>
  );
}

/** B50 Plan and billing on real data; `cancel` opens B61 over it. */
export function LivePlanScreen({ cancel = false }: { cancel?: boolean }) {
  "use no memo"; // Reads what the team set, which the compiler can't see change.
  usePlatform();
  const { data: s, error, reload } = useBillingSummary();
  const [cancelOpen, setCancelOpen] = useState(cancel);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const run = async (work: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      toast(done, { tone: "ok" });
      reload();
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  const proMonthly = s?.foundingPrice ? FOUNDING_PRO_MONTHLY : monthlyPrice("pro", s?.periodEnd ?? now);
  const renewSoon = s?.periodEnd && (s.status === "past_due" || s.periodEnd - now <= 7 * 86_400_000);
  return (
    <Screen pad={[48, 16, 0]}>
      <TitleHead title="Plan and billing" back={routes.business.more} />
      {!s ? (
        <Loading error={error} />
      ) : (
        <>
          <Hero s={s} />
          {s.status === "trialing" && s.plan === "pro" && !s.paidAhead && (
            <>
              <Text weight={600} style={{ marginTop: 16 }}>{`After ${billingDate(s.periodEnd)}`}</Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                <Slip onPress={() => router.push(routes.business.join.pay({ plan: "pro", from: "plan" }))} style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
                  <Text weight={600}>{`Keep Pro at ${inr(proMonthly)} a month`}</Text>
                  <Muted size={14}>{`${s.foundingPrice ? "Founding price, locked for 12 months. " : ""}${inr(withGst(proMonthly))} a month with GST, or ${inr(proMonthly * 10)} a year. Paid from ${billingDate(s.periodEnd)}.`}</Muted>
                </Slip>
                <Card style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
                  <Text weight={600}>Or move to Free</Text>
                  <Muted size={14}>Happens by itself if you do nothing. Your data and link stay.</Muted>
                </Card>
              </View>
            </>
          )}
          {s.paidAhead ? (
            <Panel style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 16 }}>
              <Text size={14}>{`${PLAN_NAMES[s.paidAhead.plan]} is paid from ${billingDate(s.paidAhead.from)} to ${billingDate(s.paidAhead.to)}`}</Text>
            </Panel>
          ) : null}
          {s.plan !== "free" && s.status !== "trialing" && (
            <>
              <Text weight={600} style={{ marginTop: 16 }}>
                Renewal
              </Text>
              <Card style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 8, gap: 8 }}>
                {s.cancelAtEnd || (s.next && s.next.plan !== s.plan) ? (
                  <>
                    <Text>{s.cancelAtEnd ? `Moves to Free on ${billingDate(s.periodEnd)}` : `Moves to ${PLAN_NAMES[s.next!.plan]} on ${billingDate(s.periodEnd)}`}</Text>
                    <Button tone="out" size="sm" busy={busy} onPress={() => void run(billing.resume, `${s.planName} continues`)}>
                      {`Keep ${s.planName}`}
                    </Button>
                  </>
                ) : s.renewal.method === "autopay" && s.renewal.mandate === "active" ? (
                  <>
                    <Text>UPI AutoPay is on. We message you a few days before each charge.</Text>
                    <Text>
                      <Act onPress={() => void run(billing.stopAutopay, "AutoPay is off. We'll remind you to renew.")}>Turn off AutoPay</Act>
                    </Text>
                  </>
                ) : (
                  <>
                    <Text>{`You pay each ${s.cycle} by UPI after a reminder${s.renewal.next ? `: ${inr(s.renewal.next.total)} with GST` : ""}`}</Text>
                    {renewSoon ? (
                      <Button tone="signal" size="sm" onPress={() => router.push(routes.business.join.pay({ plan: (s.next?.plan ?? s.plan) as PaidPlan, from: "plan", cycle: (s.next?.cycle ?? s.cycle) === "year" ? "year" : undefined }))}>
                        Renew now
                      </Button>
                    ) : null}
                  </>
                )}
              </Card>
            </>
          )}
          <CouponField planName={s.planName} reload={reload} />
          <Text weight={600} style={{ marginTop: 16 }}>
            Invoices
          </Text>
          {s.invoices.length ? (
            <View style={{ marginTop: 4 }}>
              {s.invoices.map((inv, i) => (
                <Card
                  key={inv.id}
                  role="button"
                  accessibilityLabel={`${inv.kind === "credit" ? "Credit note" : "Invoice"} ${inv.number}, ${inr(inv.total)}`}
                  onPress={() =>
                    void billing
                      .invoiceUrl(inv.id)
                      .then(openPage)
                      .catch((e: Error) => toast(e.message, { tone: "bad" }))
                  }
                  style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14, marginTop: i ? 8 : 0 }}
                >
                  <View>
                    <Text>{`${inv.kind === "credit" ? "Credit note" : "Invoice"} ${inv.number}`}</Text>
                    <Muted size={14}>{billingDate(inv.issuedAt)}</Muted>
                  </View>
                  <Num size={16}>{inr(inv.total)}</Num>
                </Card>
              ))}
            </View>
          ) : (
            <Muted size={14} style={{ marginTop: 4 }}>
              GST invoices appear here after each payment
            </Muted>
          )}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 16 }}>
            <Text size={14}>
              <Act onPress={() => router.push(routes.business.settings.changePlan)}>Cancel or change plan</Act>
            </Text>
          </View>
          <LiveCancelSheet s={s} open={cancelOpen} onClose={() => (cancel ? goBack(routes.business.settings.plan) : setCancelOpen(false))} onDone={reload} />
        </>
      )}
    </Screen>
  );
}

/** A code from VyapaarMate (as on the website): free days start at once; a percentage goes to the payment step for its plan. */
function CouponField({ planName, reload }: { planName: string; reload: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const use = async () => {
    const typed = code.trim();
    if (busy) return;
    if (!typed) {
      setError("Type the code first");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await billing.redeem(typed);
      if (r.kind === "days") {
        toast(`${PLAN_NAMES[r.plan]} is free until ${billingDate(r.until)}`, { tone: "ok" });
        setCode("");
        reload();
      } else {
        setCode("");
        router.push(routes.business.join.pay({ plan: r.plan, from: "plan", coupon: r.code }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginTop: 16, gap: 6 }}>
      <Text size={15} weight={600} lh={1.4}>
        Have a code from VyapaarMate
      </Text>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Field
          accessibilityLabel="Have a code from VyapaarMate"
          value={code}
          onChangeText={(v) => {
            setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20));
            if (error) setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={20}
          placeholder="Like GROW20"
          invalid={Boolean(error)}
          onSubmitEditing={() => void use()}
          style={{ flex: 1 }}
          testID="coupon-code"
        />
        <Button tone="out" busy={busy} onPress={() => void use()} style={{ height: 48 }} testID="coupon-use">
          Use code
        </Button>
      </View>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <Muted size={14}>
          {planName === "Free" ? "Free days start now; a discount applies when you pay" : "A discount applies when you start or move up to a plan"}
        </Muted>
      )}
    </View>
  );
}

/** B61 on real data. */
export function LiveCancelSheet({ s, open, onClose, onDone }: { s: BillingSummary; open: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const trial = s.status === "trialing";
  const done = async (cancel: boolean) => {
    if (cancel) {
      setBusy(true);
      try {
        await billing.cancel();
        toast(`You move to Free on ${billingDate(s.periodEnd)}`, { tone: "ok", action: { label: "Undo", onPress: () => void billing.resume().then(onDone) } });
        onDone();
      } catch (e) {
        toast((e as Error).message, { tone: "bad" });
      } finally {
        setBusy(false);
      }
    }
    onClose();
  };
  if (s.plan === "free") return null;
  return (
    <Sheet open={open} onClose={onClose} label="Cancel plan" title={`Cancel ${s.planName}?`}>
      <Text>{`Two taps, no calls. You move to Free on ${billingDate(s.periodEnd)}, ${trial ? "when your free period ends. Nothing is charged before then." : "when this period ends. No refund for the days left, and no more charges."}`}</Text>
      <Text weight={600} style={{ marginTop: 16 }}>
        What changes on Free
      </Text>
      <View style={{ gap: 4, marginTop: 4 }}>
        <Bullet>100 orders a month; customers can still order after that</Bullet>
        <Bullet>Staff phones stop working; the counter screen stays</Bullet>
        <Bullet>Offer codes and reminders to regulars stop</Bullet>
      </View>
      {s.renewal.method === "autopay" && s.renewal.mandate === "active" ? (
        <Panel style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 12 }}>
          <Text size={14}>Your UPI AutoPay mandate is cancelled too</Text>
        </Panel>
      ) : null}
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button tone="danger" size="lg" full busy={busy} onPress={() => void done(true)}>
          {trial ? "Move to Free when it ends" : `Cancel at the end of this ${s.cycle}`}
        </Button>
        <Button tone="out" size="lg" full onPress={() => void done(false)}>
          {`Keep ${s.planName}`}
        </Button>
      </View>
    </Sheet>
  );
}

/** B60 on real data: moving up is paid now (B08); moving down waits for the period end. */
export function LiveChangePlan() {
  "use no memo"; // Reads what the team set, which the compiler can't see change.
  usePlatform();
  const { data: s, error, reload } = useBillingSummary();
  const [cycle, setCycle] = useState(0);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [cancel, setCancel] = useState(false);
  if (!s) return <Loading error={error} />;
  const yearly = cycle === 1;
  const price = (plan: PaidPlan) => (plan === "pro" && s.foundingPrice ? FOUNDING_PRO_MONTHLY : MONTHLY_PRICE[plan]) * (yearly ? 10 : 1);
  const moveDown = async (plan: PlanId) => {
    setBusy(plan);
    try {
      await billing.change(plan, yearly ? "year" : "month");
      toast(`You move to ${PLAN_NAMES[plan]} on ${billingDate(s.periodEnd)}`, { tone: "ok", action: { label: "Undo", onPress: () => void billing.resume().then(reload) } });
      goBack(routes.business.settings.plan);
    } catch (e) {
      toast((e as Error).message, { tone: "bad" });
    } finally {
      setBusy(null);
    }
  };
  const card = (plan: PlanId, sub: string) => {
    const current = s.plan === plan && (plan === "free" || s.cycle === (yearly ? "year" : "month") || s.status === "trialing");
    const up = plan !== "free" && (s.plan === "free" || s.status === "trialing" || PLAN_RANK[plan] > PLAN_RANK[s.plan] || (plan === s.plan && s.cycle === "month" && yearly));
    const Box = current ? Slip : Card;
    return (
      <Box key={plan} style={{ padding: 16, marginTop: plan === "pro" ? 12 : 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Headline size={22}>{PLAN_NAMES[plan]}</Headline>
          {current ? (
            <Chip tone="ok">{s.status === "trialing" ? `Current, free till ${billingDate(s.periodEnd)}` : "Current"}</Chip>
          ) : (
            <Text>
              <Num size={22}>{plan === "free" ? "₹0" : inr(price(plan))}</Num>
              {plan !== "free" ? <Muted size={14}>{yearly ? " a year" : " a month"}</Muted> : null}
            </Text>
          )}
        </View>
        <Muted size={14} style={{ marginTop: 4 }}>
          {sub}
        </Muted>
        {!current && (
          <Button
            tone="out"
            size="sm"
            busy={busy === plan}
            style={{ marginTop: 12 }}
            onPress={() => (plan === "free" ? setCancel(true) : up ? router.push(routes.business.join.pay({ plan, from: "plan", cycle: yearly ? "year" : undefined })) : void moveDown(plan))}
          >
            {plan === "free" || up ? `Move to ${PLAN_NAMES[plan]}` : `Move to ${PLAN_NAMES[plan]} on ${billingDate(s.periodEnd)}`}
          </Button>
        )}
      </Box>
    );
  };
  return (
    <>
      <Seg items={["Monthly", "Yearly, 2 months free"]} index={cycle} onChange={setCycle} label="Billing period" style={{ marginTop: 8 }} />
      {card("pro", `Unlimited orders, 10 staff phones, up to 10 businesses, payments checked automatically${s.foundingPrice ? ". Founding price, locked for 12 months" : ""}`)}
      {card("growth", "1,500 orders a month, 3 staff phones, up to 3 businesses, offer codes, GST invoices, the Mitra daily plan")}
      {card("free", "100 orders a month, 1 business, owner plus 1 counter screen, Mitra weekly. Staff phones stop working")}
      {nextPricesLine() ? (
        <Muted size={14} style={{ marginTop: 12 }}>
          {nextPricesLine()}
        </Muted>
      ) : null}
      <LiveCancelSheet s={s} open={cancel} onClose={() => setCancel(false)} onDone={reload} />
    </>
  );
}

/** B08 on real data: the server's quote, AutoPay or a one-time payment, then the gateway's page. */
export function LivePay() {
  const params = useLocalSearchParams<{ plan?: string; cycle?: string; from?: string; coupon?: string }>();
  const plan: PaidPlan = params.plan === "pro" ? "pro" : "growth";
  const fromPlan = params.from === "plan";
  // A plan coupon checked on Plan and billing; the owner can still choose to pay without it.
  const [coupon, setCoupon] = useState<string | null>(params.coupon || null);
  const [cycle, setCycle] = useState(params.cycle === "year" ? 1 : 0);
  const [method, setMethod] = useState<"autopay" | "once">("autopay");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const [opened] = useState(() => Date.now());
  const join = joinStore.useValue();
  useEffect(() => {
    let live = true;
    billing
      .quote(plan, cycle === 1 ? "year" : "month", undefined, coupon ?? undefined)
      .then((q) => {
        if (!live) return;
        setQuote(q);
        setError(null);
      })
      .catch((e: Error) => {
        if (!live) return;
        setQuote(null);
        setError(e.message);
        // Just after registering, the server may not know the owner yet: try again shortly.
        // A code's refusal is final: the owner chooses to pay without it.
        if (tries < 5 && !coupon) setTimeout(() => setTries((t) => t + 1), 2000);
      });
    return () => {
      live = false;
    };
  }, [plan, cycle, tries, coupon]);
  const pay = async () => {
    if (busy || !quote) return;
    setBusy(true);
    setError(null);
    try {
      const started = await billing.checkout({
        plan,
        cycle: cycle === 1 ? "year" : "month",
        method: quote.kind === "addons" ? "once" : method,
        coupon: quote.coupon ?? undefined,
        billing: { address: join.billingAddress || undefined, gstin: join.billingGstin || null }
      });
      await openPayment(started.url);
      const seen = await billing.order(started.id);
      if (seen.status === "paid" || seen.status === "created") {
        if (seen.status === "paid") toast(`${inr(seen.total)} received for ${seen.planName}`, { tone: "ok" });
        else toast("Waiting for your bank. Your plan updates by itself when it goes through.", { tone: "info", ms: 6000 });
        router.dismissTo(fromPlan ? routes.business.settings.plan : routes.business.join.waiting);
      } else {
        setError(seen.failure ?? "The payment didn't go through. Nothing was charged.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const starts = quote && quote.periodStart > opened + 60_000;
  return (
    <Screen
      pad={[48, 16, 0]}
      dock={
        <Button tone="signal" size="lg" full busy={busy || !quote} onPress={() => void pay()}>
          {quote ? (method === "autopay" && quote.kind !== "addons" ? `Set up AutoPay and pay ${inr(quote.total)}` : `Pay ${inr(quote.total)}`) : "Getting the price"}
        </Button>
      }
    >
      <TitleHead title={`Pay for ${PLAN_NAMES[plan]}`} back={fromPlan ? routes.business.settings.changePlan : routes.business.join.waiting} />
      <Seg items={["Monthly", "Yearly, 2 months free"]} index={cycle} onChange={setCycle} label="Billing period" style={{ marginTop: 8 }} />
      <Slip style={{ padding: 16, marginTop: 16 }}>
        {quote ? (
          <>
            {quote.lines.map((line, i) => (
              <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
                <Muted style={{ flex: 1 }}>{line.text}</Muted>
                <Text>{inr(line.amount)}</Text>
              </View>
            ))}
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
              <Muted>GST 18%</Muted>
              <Text>{inr(quote.gst)}</Text>
            </View>
            <View style={{ height: 1, backgroundColor: color.rule, marginVertical: 8 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <Text weight={600}>Total</Text>
              <Num size={30}>{inr(quote.total)}</Num>
            </View>
            <Muted size={13} style={{ marginTop: 8 }}>
              {`${starts ? `Starts on ${billingDate(quote.periodStart)}, when your free months end, ` : "Starts now, "}until ${billingDate(quote.periodEnd)}`}
            </Muted>
          </>
        ) : (
          <>
            <Muted>{error ?? "Getting the price"}</Muted>
            {error && coupon ? (
              <Button tone="out" size="sm" onPress={() => setCoupon(null)} style={{ marginTop: 8, alignSelf: "flex-start" }}>
                Pay without the code
              </Button>
            ) : null}
          </>
        )}
      </Slip>
      {quote && quote.kind !== "addons" ? (
        <>
          <Text weight={600} style={{ marginTop: 16 }}>
            How to pay
          </Text>
          {(
            [
              ["autopay", "UPI AutoPay", "Approve once in your UPI app. We message you a few days before each charge; turn it off any time."],
              ["once", "Pay once by UPI", `We remind you 7, 3 and 1 day before the next ${cycle === 1 ? "year" : "month"}`]
            ] as const
          ).map(([value, title, sub]) => {
            const Box = method === value ? Slip : Card;
            return (
              <Box key={value} role="button" accessibilityLabel={`${title}${method === value ? ", chosen" : ""}`} onPress={() => setMethod(value)} style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 }}>
                <Text weight={600}>{title}</Text>
                <Muted size={14}>{sub}</Muted>
              </Box>
            );
          })}
        </>
      ) : null}
      {error && quote ? (
        <Text color={color.alert} size={14} style={{ marginTop: 12 }}>
          {error}
        </Text>
      ) : null}
      <Muted size={13} style={{ marginTop: 12 }}>
        Billed by PSHR INNOVEX PRIVATE LIMITED. Your GST invoice is in Plan and billing after you pay.
      </Muted>
    </Screen>
  );
}

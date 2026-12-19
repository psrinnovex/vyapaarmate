import { router } from "expo-router";
import { COMPANY } from "@shared/company";
import { date, inr, time } from "@shared/sync/format";
import { Button, Card, Headline, Reveal, Screen, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { DockButton, KeyLines } from "@/screens/business/forms";
import { pdfDocument } from "@/screens/business/files/pdf";
import { saveFile } from "@/screens/business/files/save";
import { addPeriod, dayMonth, PLAN_LABEL, priceFor, type JoinData } from "@/screens/business/join/logic";
import { JoinLoading, ResultMark, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

/** The demo GST invoice as a one-page PDF (no money moved, and it says so). */
function invoice(d: JoinData) {
  const p = d.payment;
  if (!p) return null;
  const base = Math.round(p.amount / 1.18);
  return pdfDocument([
    { text: COMPANY.legalName, size: 16, bold: true },
    ...(COMPANY.gstin ? [{ text: `GSTIN ${COMPANY.gstin}` }] : []),
    { text: "Tax invoice (demo, not a real invoice)", size: 11 },
    { text: `Invoice ${p.invoice}`, bold: true, gap: 18 },
    { text: `Date ${date(p.at)}, ${time(p.at)}` },
    { text: `Billed to ${d.shopName}`, gap: 14, bold: true },
    { text: d.billingAddress },
    ...(d.billingGstin ? [{ text: `GSTIN ${d.billingGstin}` }] : []),
    { text: `VyapaarMate ${PLAN_LABEL[p.plan]}, 1 ${p.cycle} (SAC 998314)`, gap: 18 },
    { text: `Taxable value  Rs. ${(base / 100).toFixed(2)}` },
    { text: `GST 18%  Rs. ${((p.amount - base) / 100).toFixed(2)}` },
    { text: `Total paid  Rs. ${(p.amount / 100).toFixed(2)}`, bold: true },
    { text: `Paid by ${p.method === "autopay" ? "UPI AutoPay" : "UPI"}, ref ${p.ref}`, gap: 14 },
  ]);
}

/** B08b You're on Growth (or Pro): the demo payment's receipt and its GST invoice. */
export default function RegisterPaid() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  if (!loaded) return <JoinLoading />;
  const p = d.payment;
  const plan = p?.plan ?? d.payPlan;
  const amount = inr(p ? p.amount : priceFor("growth", 0).total);
  const next = p ? addPeriod(p.at, p.cycle) : null;
  const back = d.returnTo;

  const download = async () => {
    const pdf = invoice(d);
    if (!pdf || !p) return toast("Pay first; the invoice comes with the payment", { tone: "info" });
    try {
      await saveFile(`${p.invoice.replace(/\//g, "-")}.pdf`, pdf, "pdf", "GST invoice");
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    }
  };

  return (
    <Screen
      pad={[96, 16, 0]}
      dock={
        <DockButton
          onPress={() => {
            if (back) {
              joinStore.set({ returnTo: null });
              router.dismissTo(routes.business.settings.plan);
            } else goStep(routes.business.join.agreements);
          }}
        >
          {back ? "Back to plan and billing" : "Continue to agreements"}
        </DockButton>
      }
    >
      <Reveal>
        <ResultMark ok />
      </Reveal>
      <Headline size={38} style={{ marginTop: 20 }}>
        {`You're on ${PLAN_LABEL[plan]}`}
      </Headline>
      <Text style={{ marginTop: 8 }}>
        {amount} paid by {p?.method === "once" ? "UPI" : "UPI AutoPay"}.{" "}
        {p?.method === "once" ? `We'll remind you before ${next ? dayMonth(next) : "the next month"}.` : `Next charge ${amount} on ${next ? dayMonth(next) : "26 December"}; we'll message you the day before.`}
      </Text>
      <Card style={{ padding: 16, marginTop: 20 }}>
        <KeyLines
          lines={[
            ["Invoice", p?.invoice ?? "PSHR/26-27/01842"],
            ["Paid", p ? `${date(p.at)}, ${time(p.at)}` : "26 Nov 2026, 2:14 pm"],
            ["UPI ref", p?.ref ?? "433901772654"],
          ]}
        />
      </Card>
      <Button tone="out" size="sm" full icon="download" style={{ marginTop: 12 }} onPress={() => void download()}>
        GST invoice (PDF)
      </Button>
    </Screen>
  );
}

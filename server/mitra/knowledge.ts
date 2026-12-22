import { ADDON_NAMES, ADDON_PRICE, FOUNDING, FOUNDING_PRO_MONTHLY, LIMITS, MONTHLY_PRICE, PLAN_NAMES, type PlanId } from "@/features/billing/plans";
import { platformFacts, type PlatformFacts } from "@/features/platform";
import { ARTICLES } from "@/screens/site/parts/help-articles";
import { questions } from "@/screens/site/parts/questions";

/**
 * What Mitra knows about VyapaarMate itself: the help centre articles and the home page questions
 * (the same words the website shows), and the plans with their prices and limits from
 * features/billing/plans.ts. Built once per server and kept.
 */

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const limit = (n: number) => (Number.isFinite(n) ? String(n) : "unlimited");
const plain = (s: string) => s.replace(/\*\*/g, "");

function plans() {
  const ids: PlanId[] = ["free", "growth", "pro"];
  const line = (id: PlanId) => {
    const l = LIMITS[id];
    const price = id === "free" ? "free" : `${rupees(MONTHLY_PRICE[id])} a month or ${rupees(MONTHLY_PRICE[id] * 10)} a year, plus 18% GST`;
    return `${PLAN_NAMES[id]}: ${price}. Orders a month ${limit(l.ordersPerMonth)}, menu items ${limit(l.items)}, staff phones ${l.staffSeats}, counter screens ${l.counterScreens}, kitchen tablets ${l.kitchenTablets}, offers ${l.offers ? "yes" : "no"}, automatic WhatsApp updates ${l.autoWhatsApp ? "yes" : "no"}, GST invoices ${l.gstInvoices ? "yes" : "no"}, reminders to regulars ${l.campaigns ? "yes" : "no"}, Mitra questions a month ${limit(l.mitraQuestions)}.`;
  };
  return [
    ...ids.map(line),
    `Extras on Growth and Pro, a month: ${(Object.keys(ADDON_PRICE) as (keyof typeof ADDON_PRICE)[]).map((k) => `${ADDON_NAMES[k]} ${rupees(ADDON_PRICE[k])}`).join(", ")}.`,
    `Founding 100: the first ${FOUNDING.seats} businesses to register get Pro free for ${FOUNDING.months} months from the day they register, with a ₹0 invoice and no card; after those places, businesses pay; an owner may run 1 business on Free, up to 3 on Growth and up to 10 on Pro, by the best plan among them; staying on Pro after that costs ${rupees(FOUNDING_PRO_MONTHLY)} a month, locked for ${FOUNDING.lockMonths} months.`,
    "Payments confirmed automatically: on every plan, once the owner adds their own Cashfree App ID and secret key in Settings, Getting paid. Cashfree charges its own fee on each payment; VyapaarMate takes nothing from it.",
  ].join("\n");
}

let cached: { from: PlatformFacts; text: string } | null = null;

export function vyapaarmateKnowledge() {
  // Prices and the launch can change while the server runs.
  if (cached?.from === platformFacts()) return cached.text;
  const help = ARTICLES.map((a) => {
    const body = a.body
      .map((b) => ("p" in b ? plain(b.p) : "h" in b ? `${plain(b.h)}:` : b.ol.map((step, i) => `${i + 1}. ${plain(step)}`).join(" ")))
      .join(" ");
    return `${a.title} (for ${a.for.join(" and ")}): ${body}`;
  });
  const faq = questions().map((q) => `${q.q} ${q.a}`);
  const text = [`Plans and prices:\n${plans()}`, `Help centre:\n${help.join("\n")}`, `Common questions:\n${faq.join("\n")}`].join("\n\n");
  cached = { from: platformFacts(), text };
  return text;
}

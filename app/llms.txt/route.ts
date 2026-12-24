import { LIMITS, MONTHLY_PRICE, rupees } from "@/features/billing/plans";
import { cityWords } from "@/features/cities";
import { absoluteUrl, company } from "@/lib/site";
import { ARTICLES } from "@/screens/site/parts/help-articles";
import { KINDS } from "@/screens/site/parts/kinds";
import { questions } from "@/screens/site/parts/questions";
import { loadPlatform } from "@/server/platform";

/**
 * /llms.txt: VyapaarMate in plain words for AI answer engines (llmstxt.org), built from the same
 * plans, pages and answers the website shows, so the two never disagree.
 */
export const dynamic = "force-static";
export const revalidate = 3600;

const orders = (n: number) => (Number.isFinite(n) ? `${n.toLocaleString("en-IN")} orders or bookings a month` : "unlimited orders and bookings");

export async function GET() {
  const { launch: { open }, served } = await loadPlatform({ fresh: true });
  const lines = [
    "# VyapaarMate",
    "",
    "> VyapaarMate gives small Indian shops (tiffin centres, kirana stores, bakeries, cloud kitchens, salons and clinics) their own order and booking link, UPI payments straight to the shop's own bank account, WhatsApp updates and GST bills. It takes 0% commission: customers pay the shop's UPI ID directly.",
    "",
    `VyapaarMate is made by ${company.name}, India, and is ${open ? "open" : "launching"} in ${cityWords(served)}${served.everywhere ? "" : " first, with more cities to follow"}. ${open ? "" : "It is not open to the public yet: shops and customers can pre-register. "} Customers order in the browser or the VyapaarMate app; shops run on the VyapaarMate Business app and a counter screen that stay in sync live.`,
    "",
    "## Plans",
    "",
    "Prices are per shop, before 18% GST. A year costs ten months.",
    "",
    `- Free: ${rupees(0)}, ${orders(LIMITS.free.ordersPerMonth)}`,
    `- Growth: ${rupees(MONTHLY_PRICE.growth)} a month or ${rupees(MONTHLY_PRICE.growth * 10)} a year, ${orders(LIMITS.growth.ordersPerMonth)}`,
    `- Pro: ${rupees(MONTHLY_PRICE.pro)} a month or ${rupees(MONTHLY_PRICE.pro * 10)} a year, ${orders(LIMITS.pro.ordersPerMonth)}`,
    "",
    "## Questions",
    "",
    ...questions().flatMap((item) => [`### ${item.q}`, "", item.a, ""]),
    "## Pages",
    "",
    `- [Home](${absoluteUrl("/")})`,
    `- [Pricing](${absoluteUrl("/pricing")})`,
    ...(open
      ? [`- [Find a shop](${absoluteUrl("/shops")})`, `- [Register your shop](${absoluteUrl("/join")})`, `- [Try the demo](${absoluteUrl("/demo")})`, `- [Install the apps](${absoluteUrl("/install")})`]
      : [`- [Pre-register](${absoluteUrl("/pre-register")})`]),
    ...KINDS.map((k) => `- [VyapaarMate for ${k.chip.toLowerCase()}](${absoluteUrl(`/for/${k.slug}`)}): ${k.description}`),
    "",
    "## Help",
    "",
    ...ARTICLES.map((a) => `- [${a.title}](${absoluteUrl(`/help/${a.slug}`)})`),
    "",
    "## Contact",
    "",
    `- Email: ${company.supportEmail}`,
    `- [Contact page](${absoluteUrl("/contact")})`,
    ""
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

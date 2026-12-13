import { LIMITS, MONTHLY_PRICE, PLAN_NAMES, type PlanId } from "@/features/billing/plans";
import { jsonLd } from "@/lib/seo";
import { absoluteUrl, siteConfig } from "@/lib/site";
import { breadcrumbListNode, graph, organizationId, organizationNode, websiteNode } from "@/lib/structured-data";

/**
 * Structured data (schema.org JSON-LD) for search engines and AI answer engines: who makes
 * VyapaarMate, what it costs and the questions the pages answer. Every fact here is also on the page.
 */
export function JsonLd({ nodes }: { nodes: unknown[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(graph(nodes)) }} />;
}

/** On every website page. */
export const siteNodes = () => [organizationNode(), websiteNode()];

const monthly = (plan: PlanId) => (plan === "free" ? 0 : MONTHLY_PRICE[plan]);
const orders = (plan: PlanId) => (Number.isFinite(LIMITS[plan].ordersPerMonth) ? `${LIMITS[plan].ordersPerMonth.toLocaleString("en-IN")} orders or bookings a month` : "Unlimited orders and bookings");

/** VyapaarMate as an app with its three plans; prices per shop a month, before 18% GST. */
export function softwareNode() {
  return {
    "@type": "SoftwareApplication",
    "@id": absoluteUrl("/#software"),
    name: siteConfig.name,
    url: absoluteUrl("/"),
    description: siteConfig.description,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    inLanguage: siteConfig.language,
    publisher: { "@id": organizationId },
    offers: (["free", "growth", "pro"] as const).map((plan) => ({
      "@type": "Offer",
      name: PLAN_NAMES[plan],
      description: orders(plan),
      price: (monthly(plan) / 100).toFixed(2),
      priceCurrency: "INR",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: (monthly(plan) / 100).toFixed(2),
        priceCurrency: "INR",
        unitText: "MONTH",
        valueAddedTaxIncluded: false
      }
    }))
  };
}

/** Questions and answers exactly as the page shows them. */
export function faqNode(path: string, items: readonly { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    "@id": `${absoluteUrl(path)}#questions`,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a }
    }))
  };
}

export const crumbs = (items: { name: string; path: string }[]) => breadcrumbListNode(items);

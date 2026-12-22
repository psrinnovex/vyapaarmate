import { compareVersions, platformFacts } from "@/features/platform";
import { route } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * The oldest phone-app version that may still place orders and payments, for apps before 1.0.8: they
 * don't say which app they are, so they get the lower of the two set in the team console (Settings,
 * Phone apps). Newer apps read their own from /api/v2/platform. Older apps than this show "Update to
 * keep ordering" (CA10).
 */
export const GET = route(async () => {
  const { customer, business } = platformFacts().apps;
  const min = compareVersions(customer.min, business.min) <= 0 ? customer.min : business.min;
  return Response.json({ min }, { headers: { "cache-control": "public, max-age=300" } });
});

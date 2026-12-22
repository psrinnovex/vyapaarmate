import { route } from "@/server/http";
import { platformFacts } from "@/features/platform";

export const dynamic = "force-dynamic";

/**
 * What the team set for the platform (features/platform.ts): company details, plan prices, the oldest
 * app versions, the notice and what is paused. Public, the same for everyone, and read by the phone
 * apps and open web pages every few minutes; a shared copy is kept for half a minute.
 */
export const GET = route(async () => Response.json(platformFacts(), { headers: { "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" } }));

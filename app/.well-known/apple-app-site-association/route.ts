/**
 * Lets the customer app (com.pshrinnovex.vyapaarmate) open password reset links on iOS.
 * Set APPLE_TEAM_ID (the Apple developer team) before the first App Store build; until then this is 404.
 */
export const dynamic = "force-static";

export function GET() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return new Response("Not found", { status: 404 });
  const body = { applinks: { details: [{ appIDs: [`${team}.com.pshrinnovex.vyapaarmate`], components: [{ "/": "/reset-password/new*" }] }] } };
  return Response.json(body, { headers: { "cache-control": "public, max-age=3600" } });
}

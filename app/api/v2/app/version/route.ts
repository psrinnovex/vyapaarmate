/**
 * The oldest phone-app version that may still place orders and payments. Raise VM_MIN_APP_VERSION
 * (for example "1.2.0") when a release changes how orders or payments work; older apps then show
 * "Update to keep ordering" (CA10). Defaults to 1.0.0, so every version is allowed.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const min = process.env.VM_MIN_APP_VERSION?.trim() || "1.0.0";
  return Response.json({ min }, { headers: { "cache-control": "public, max-age=300" } });
}

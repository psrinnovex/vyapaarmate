/**
 * Lets the customer app (com.pshrinnovex.vyapaarmate) open password reset links on Android.
 * Set ANDROID_CERT_SHA256 to the app signing key's SHA-256 fingerprint (from Play Console or
 * `eas credentials`; several may be comma separated) before the first Play build; until then this is 404.
 */
export const dynamic = "force-static";

export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((v) => v.trim()).filter(Boolean);
  if (!prints.length) return new Response("Not found", { status: 404 });
  const body = [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.pshrinnovex.vyapaarmate", sha256_cert_fingerprints: prints } }];
  return Response.json(body, { headers: { "cache-control": "public, max-age=3600" } });
}

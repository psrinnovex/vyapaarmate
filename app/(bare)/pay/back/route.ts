import { NextResponse, type NextRequest } from "next/server";
import { safeReturn } from "@/server/billing/service";

/**
 * Where a gateway's set-up page returns to when it was opened from a phone app: hands the
 * browser back to the app's own address (only our two app schemes, or a path on this site).
 */
export function GET(request: NextRequest) {
  const to = safeReturn(request.nextUrl.searchParams.get("to"), "/console/settings/bank");
  return NextResponse.redirect(to.startsWith("/") ? new URL(to, request.nextUrl.origin) : to, 302);
}

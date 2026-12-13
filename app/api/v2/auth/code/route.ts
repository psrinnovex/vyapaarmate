import { codeOptions, requestCode } from "@/server/auth/flows";
import { route } from "@/server/http";

// Read the settings on every request, never at build time.
export const dynamic = "force-dynamic";

/** Where codes can go right now (phone, email), so sign-in screens offer what works. */
export const GET = route(codeOptions);

/** Sends a six-digit sign-in code to a phone, or to an email while phone codes are off. */
export const POST = route(requestCode);

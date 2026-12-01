import { requestCode } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Sends a six-digit sign-in code to a phone. */
export const POST = route(requestCode);

import { requestEmailCode } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Emails a code to check an address for the signed-in account. */
export const POST = route(requestEmailCode);

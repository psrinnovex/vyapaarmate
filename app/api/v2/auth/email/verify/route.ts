import { confirmEmailCode } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Checks the email code and saves the address on the account. */
export const POST = route(confirmEmailCode);

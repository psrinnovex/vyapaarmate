import { requestReset } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Emails a link (30 minutes) to choose a new password. */
export const POST = route(requestReset);

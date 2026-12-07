import { endOtherSession, listSessions } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Where this account is signed in (B48 Devices). */
export const GET = route(listSessions);

/** Signs out another device (?id=<handle>) or every other device (?id=others). */
export const DELETE = route(endOtherSession);

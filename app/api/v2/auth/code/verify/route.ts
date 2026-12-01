import { confirmCode } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Checks the code and signs the person in (creating a customer account on first use). */
export const POST = route(confirmCode);

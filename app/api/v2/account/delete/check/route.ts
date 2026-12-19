import { checkDeletionCode } from "@/server/deletion";
import { route } from "@/server/http";

/** Checks the code and answers what deleting does, with a 10-minute ticket to go ahead. */
export const POST = route(checkDeletionCode);

import { confirmDeletion } from "@/server/deletion";
import { route } from "@/server/http";

/** Deletes the account a ticket from /check is for. */
export const POST = route(confirmDeletion);

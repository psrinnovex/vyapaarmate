import { sendDeletionCode } from "@/server/deletion";
import { route } from "@/server/http";

/** Sends a code to the phone or email of the account to delete (/delete-account and the Business app). */
export const POST = route(sendDeletionCode);

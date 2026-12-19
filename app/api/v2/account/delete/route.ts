import { deleteSignedIn, signedInPlan } from "@/server/deletion";
import { route } from "@/server/http";

/** What deleting the signed-in account does: businesses that close, a team left, or what to finish first. */
export const GET = route(signedInPlan);

/**
 * Deletes the signed-in account, only right after a fresh code (within 10 minutes of signing in).
 * Customers' orders stay with the shops as bills; an owner's businesses close (server/deletion.ts).
 */
export const POST = route(deleteSignedIn);

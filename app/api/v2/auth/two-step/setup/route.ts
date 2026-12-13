import { finishTwoStepSetup, twoStepSetup } from "@/server/auth/flows";
import { route } from "@/server/http";

/** An admin's first sign-in: a new authenticator secret to scan (GET), then a code from it to save it (POST). */
export const GET = route(twoStepSetup);
export const POST = route(finishTwoStepSetup);

import { twoStep } from "@/server/auth/flows";
import { route } from "@/server/http";

/** The admin authenticator code, or a one-time recovery code. */
export const POST = route(twoStep);

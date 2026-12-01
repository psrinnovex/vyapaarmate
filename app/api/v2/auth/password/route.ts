import { passwordSignIn } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Phone or email and password. Admins go on to the two-step check. */
export const POST = route(passwordSignIn);

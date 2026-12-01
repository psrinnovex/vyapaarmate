import { setPassword } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Sets or changes the signed-in person’s password; other devices are signed out. */
export const POST = route(setPassword);

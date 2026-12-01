import { me } from "@/server/auth/flows";
import { route } from "@/server/http";

/** Who is signed in on this device. */
export const GET = route(me);

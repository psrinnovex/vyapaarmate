import { resetPassword } from "@/server/auth/flows";
import { route } from "@/server/http";

export const POST = route(resetPassword);

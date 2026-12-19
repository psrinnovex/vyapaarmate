import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { mitraUse } from "@/server/admin/mitra";

/** Mitra's questions today and this month, and whether the model is set up (team only). */
export const GET = route(async (request: Request) => json(await mitraUse(await grantFor(request), request)));

import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { templatesInUse } from "@/server/admin/templates";

/** The WhatsApp templates in use and how this week's messages fared (team only). */
export const GET = route(async (request: Request) => json(await templatesInUse(await grantFor(request))));

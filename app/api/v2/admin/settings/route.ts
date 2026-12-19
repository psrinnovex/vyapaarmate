import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { consoleSettings } from "@/server/admin/settings";

/** How payments, WhatsApp and email are set up here, without any key (team only). */
export const GET = route(async (request: Request) => json(await consoleSettings(await grantFor(request))));

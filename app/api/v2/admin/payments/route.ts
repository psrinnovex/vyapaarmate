import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { gatewayEvents } from "@/server/admin/payments";

/** This week's payment gateway webhooks and the shop refunds still in progress (team only). */
export const GET = route(async (request: Request) => json(await gatewayEvents(await grantFor(request))));

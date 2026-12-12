import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { opsSummary } from "@/server/ops/admin";

/** System health: live devices, requests and errors, jobs, payment callbacks, open issues (admin only). */
export const GET = route(async (request: Request) => json(await opsSummary(await grantFor(request))));

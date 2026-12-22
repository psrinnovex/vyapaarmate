import { json, route } from "@/server/http";
import { mayEnter } from "@/server/launch";

/** Whether this device may use VyapaarMate now: always after launch, before it only when signed in as someone invited. */
export const GET = route(async (request: Request) => json({ in: await mayEnter(request) }));

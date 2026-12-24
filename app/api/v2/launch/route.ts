import { z } from "zod";
import { guestKey } from "@/features/launch";
import { body, clientIp, HttpError, json, route } from "@/server/http";
import { mayEnter, onTheList } from "@/server/launch";

/** Whether this device may use VyapaarMate now: always after launch, before it only when signed in as someone invited. */
export const GET = route(async (request: Request) => json({ in: await mayEnter(request) }));

/** Whether a number or email is on the team's list, asked on the invitation page before any sign-in or shop form opens. */
export const POST = route(async (request: Request) => {
  const who = guestKey((await body(request, z.object({ who: z.string().max(120) }).strict())).who);
  if (!who) throw new HttpError(400, "Enter a 10-digit mobile number or an email like name@example.com");
  const email = who.includes("@");
  return json({ in: await onTheList({ phone: email ? null : who, email: email ? who : null }, clientIp(request)) });
});

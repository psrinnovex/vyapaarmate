import { routes } from "@/routes";

/**
 * Where a business person lands after signing in, the same home the app opens on: B10 while the
 * shop waits for the team (or was sent back for changes), otherwise BA04 the first time on this
 * phone, then the counter. Never a settings or More screen.
 */
export function businessLanding(status: string | undefined, permissionsAsked: boolean) {
  if (status === "PENDING" || status === "REJECTED") return routes.business.join.waiting;
  return permissionsAsked ? routes.business.counter : routes.business.permissions;
}

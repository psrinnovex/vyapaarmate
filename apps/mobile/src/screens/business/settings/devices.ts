import type { SignedInDevice } from "@/sync/account";

/** B48 on real data: what a signed-in device is called, and when it was last used (Asia/Kolkata). */
export const deviceTitle = (d: Pick<SignedInDevice, "current" | "kind">) => (d.current ? "This phone" : d.kind === "app" ? "Phone app" : "Website");

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const clock = (at: number) => timeFmt.format(at).replace("AM", "am").replace("PM", "pm");

export function lastUsed(d: Pick<SignedInDevice, "current" | "lastSeen">, now: number) {
  if (d.current || now - d.lastSeen < 60_000) return "In use now";
  if (dayFmt.format(d.lastSeen) === dayFmt.format(now)) return `Last used today ${clock(d.lastSeen)}`;
  if (dayFmt.format(d.lastSeen) === dayFmt.format(now - 86_400_000)) return `Last used yesterday ${clock(d.lastSeen)}`;
  return `Last used ${dateFmt.format(d.lastSeen)}, ${clock(d.lastSeen)}`;
}

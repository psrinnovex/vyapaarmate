import { localKey } from "@/features/sync/demo-scope";
import type { PreRegistration } from "./launch";

/** What someone already told us, carried to the pre-registration form in this tab and never in the address. */
const KEY = localKey("vyapaarmate.pre-fill");

export function keepForPreRegister(values: Partial<PreRegistration>) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(values));
  } catch {
    // Private window: they type it.
  }
}

export function takeForPreRegister(): Partial<PreRegistration> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Partial<PreRegistration>;
    sessionStorage.removeItem(KEY);
    return Object.fromEntries(Object.entries(saved).filter(([, value]) => typeof value === "string"));
  } catch {
    return {};
  }
}

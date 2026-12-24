import { useSyncExternalStore } from "react";
import { guestKey } from "@shared/launch";
import { api, useAccount } from "./account";
import { SYNC_MODE } from "./config";
import { usePlatform } from "./platform";

/**
 * The invitation, before launch, as on the website (features/invited.ts): the server finds the number or
 * email on the team's list before a form that makes an account opens. Kept while the app runs. It opens
 * screens, nothing else: codes and every API call check the list on the server again.
 */
let invited = "";
const listeners = new Set<() => void>();
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** Whether a number or email is on the team's list; one that is gets kept. */
export async function askInvited(who: string): Promise<boolean> {
  const answer = await api<{ in: boolean }>("/api/v2/launch", { who });
  if (answer.in) {
    invited = guestKey(who) ?? "";
    listeners.forEach((tell) => tell());
  }
  return answer.in;
}

/** The invited number or email, or "". */
export const useInvited = () => useSyncExternalStore(listen, () => invited, () => invited);

/** Closed to the public: only invited people come in. Never in sample mode. */
export const useClosed = () => !usePlatform().launch.open && SYNC_MODE === "remote";

/** Whether this person may start a registration: after launch anyone, before it only someone invited. */
export function useMayCome() {
  const closed = useClosed();
  const known = useInvited();
  const { account } = useAccount();
  return !closed || !!known || !!account;
}

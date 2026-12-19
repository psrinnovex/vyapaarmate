"use client";

import { useAccount } from "@/features/sync/account";
import { teamCan } from "@/features/team";

/** What the signed-in teammate's role lets them do (features/team.ts); the server checks again. */
export function useCan() {
  const { account } = useAccount();
  return (action: string) => account?.role === "admin" && teamCan(account.job ?? null, action);
}

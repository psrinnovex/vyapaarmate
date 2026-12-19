"use client";

import { toast } from "@/ui/vm";
import { useAccount } from "@/features/sync/account";
import type { MutationArgs, MutationName } from "@/features/sync/model";
import { useClient } from "@/features/sync/react";
import { teamCan } from "@/features/team";

/** What the signed-in teammate's role lets them do (features/team.ts); the server checks again. */
export function useCan() {
  const { account } = useAccount();
  return (action: string) => account?.role === "admin" && teamCan(account.job ?? null, action);
}

/** Runs one team action through sync and says why when the rules refuse it. */
export function useAct() {
  const client = useClient();
  return <N extends MutationName>(name: N, args: MutationArgs[N]) => {
    const r = client.mutate(name, args);
    if (!r.ok) toast(r.error, { tone: "bad" });
    return r.ok;
  };
}

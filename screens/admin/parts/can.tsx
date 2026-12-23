"use client";

import type { ReactNode } from "react";
import Link from "@/ui/link";
import { toast } from "@/ui/vm";
import { useAccount } from "@/features/sync/account";
import type { MutationArgs, MutationName } from "@/features/sync/model";
import { useClient } from "@/features/sync/react";
import { pageOpens, teamCan } from "@/features/team";

/** What the signed-in teammate's role lets them see or do (features/team.ts); the server checks again. */
export function useCan() {
  const { account } = useAccount();
  return (what: string) => account?.role === "admin" && teamCan(account.access ?? [], what);
}

/** Whether the signed-in teammate's role opens a page of the console. */
export function useOpens() {
  const { account } = useAccount();
  return (href: string) => account?.role === "admin" && pageOpens(account.access ?? [], href);
}

/** Words that lead to another page of the console, or only the words when the role doesn't open it. */
export function PageLink({ href, children, style }: { href: string; children: ReactNode; style?: React.CSSProperties }) {
  const opens = useOpens();
  if (!opens(href)) return <span style={style}>{children}</span>;
  return <Link href={href} transitionTypes={["nav-forward"]} style={style}>{children}</Link>;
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

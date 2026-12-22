/** Before launch only the team and the people it invited use the apps (features/launch.ts on the server's side). */
export type Entry = "open" | "asking" | "shut";

export interface EntryFacts {
  /** The team's settings have arrived, or were kept from the last launch. */
  known: boolean;
  /** VyapaarMate is open to everyone. */
  open: boolean;
  /** The phone knows who is signed in; null when nobody is. */
  loaded: boolean;
  account: string | null;
  /** What the server last said about an account: whether it may come in before launch. */
  answer: { account: string; in: boolean } | null;
}

export function entryFor({ known, open, loaded, account, answer }: EntryFacts): Entry {
  if (!known || !loaded) return "asking";
  if (open) return "open";
  if (!account) return "shut";
  if (answer?.account !== account) return "asking";
  return answer.in ? "open" : "shut";
}

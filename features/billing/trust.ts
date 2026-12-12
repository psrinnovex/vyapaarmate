/**
 * The rule for paying at the counter (server/trust.ts, docs/fees-and-trust.md), on a customer's
 * marks from the last 90 days that they haven't disputed: a missed order is a strike, two late
 * cancels make one, and so do three pay-at-counter orders the customer cancelled before the shop
 * accepted them; one strike is forgiven; with two or more they pay by UPI when ordering until
 * three orders after the last strike were collected.
 */
export interface TrustRecord {
  strikes: number;
  doneSince: number;
  payAtCounter: boolean;
}

export function judge(marks: { kind: string; at: number }[]): TrustRecord {
  const noShows = marks.filter((r) => r.kind === "no_show");
  const lates = marks.filter((r) => r.kind === "late_cancel");
  const cancels = marks.filter((r) => r.kind === "cancel");
  const strikes = noShows.length + Math.floor(lates.length / 2) + Math.floor(cancels.length / 3);
  const lastStrike = [...noShows, ...lates, ...cancels].map((r) => r.at).sort((a, b) => b - a)[0] ?? 0;
  const doneSince = marks.filter((r) => r.kind === "done" && r.at > lastStrike).length;
  return { strikes, doneSince, payAtCounter: strikes < 2 || doneSince >= 3 };
}

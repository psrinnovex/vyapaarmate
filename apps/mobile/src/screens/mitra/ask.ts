import { answerQuestion, BASIS, FALLBACK, spanOf, suggestions, type AnswerKind } from "@shared/mitra/answer";
import { dayFor } from "@shared/mitra/days";
import type { Topic } from "@shared/mitra/understand";
import { addDays, dayParts, daysBetween, WEEKDAYS_SHORT, weekdayOf } from "@shared/mitra/words";
import type { Scope } from "./engine";

/**
 * Ask Mitra (AI2) on the phone: the shared engine (features/mitra/answer.ts, the same as the
 * website's) answers from the shop's own records, on this phone, with no network: counts and money
 * exactly, forecasts as ranges, suggestions marked as such. A question it doesn't place goes to the
 * server's language model (app/(business)/mitra/ask.tsx).
 */

/** The demo's starting questions. */
export const SUGGESTED = ["What should I make tomorrow?", "Which regulars stopped coming?", "Is my coffee price right?"];

/** The spoken question the voice demo sends (the website's), with its English. */
export const SPOKEN = { q: "రేపు ఏమి ఎంత తయారు చేయాలి?", en: "What should I make tomorrow, and how much?" };

export { FALLBACK, suggestions };

export interface Answer {
  /** What the question was about; null when Mitra didn't place it. */
  intent: Topic | null;
  /** What was answered ("Sales this week"), shown above the answer so a misread question shows at once. */
  title: string;
  text: string;
  /** What the answer rests on, shown under it. */
  basis: string;
  kind?: AnswerKind;
  /** The main figure in Telugu or Hindi, for a question asked in that language. */
  local?: string;
  /** Sales by day, for a sales answer over several days; `low` marks days well under the average. */
  chart?: { label: string; value: number; low: boolean }[];
  /** The answer in Telugu, for "Listen in Telugu". */
  telugu?: string;
}

/** Answers a question from the shop's records on this phone. */
export function answer(question: string, scope: Scope): Answer {
  const a = answerQuestion(question, scope);
  if (!a.topic || !a.text) return { intent: null, title: "", text: FALLBACK, basis: BASIS.none, kind: "none" };
  const out: Answer = { intent: a.topic, title: a.title, text: a.text, basis: BASIS[a.kind], kind: a.kind };
  if (a.local) out.local = a.local;
  if (a.local && a.script === "te") out.telugu = a.local;
  if (a.topic === "sales" && a.period && a.period !== "today" && a.period !== "yesterday" && a.period !== "tomorrow") {
    const span = spanOf(a.period, scope.now);
    const n = daysBetween(span.from, span.to) + 1;
    const days = Array.from({ length: n }, (_, i) => dayFor(scope.world, scope.shopId, addDays(span.from, i), scope.now));
    const avg = days.reduce((s, d) => s + d.sales, 0) / n;
    if (n > 1) out.chart = days.map((d) => ({ label: n <= 7 ? WEEKDAYS_SHORT[weekdayOf(d.day)] : String(dayParts(d.day).date), value: d.sales, low: d.sales < avg * 0.85 }));
  }
  return out;
}

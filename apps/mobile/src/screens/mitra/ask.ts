import { answerQuestion, BASIS, FALLBACK, spanOf, suggestions, type AnswerKind, type MitraAnswer } from "@shared/mitra/answer";
import { replyTo, welcome, type Here, type LastTurn } from "@shared/mitra/converse";
import { dayFor } from "@shared/mitra/days";
import type { Topic } from "@shared/mitra/understand";
import { addDays, dayParts, daysBetween, WEEKDAYS_SHORT, weekdayOf } from "@shared/mitra/words";
import type { Scope } from "./engine";

/**
 * Ask Mitra (AI2) on the phone: the shared engine (features/mitra/converse.ts, the same as the
 * website's) answers small talk and questions about the shop's numbers on this phone, from its own
 * records, with no network: counts and money exactly, forecasts as ranges, suggestions marked as
 * such. A question that needs thinking, or that it doesn't place, goes to the server's language
 * model (app/(business)/mitra/ask.tsx).
 */

/** The demo's starting questions. */
export const SUGGESTED = ["What should I make tomorrow?", "Which regulars stopped coming?", "Is my coffee price right?"];

/** The spoken question the voice demo sends (the website's), with its English. */
export const SPOKEN = { q: "రేపు ఏమి ఎంత తయారు చేయాలి?", en: "What should I make tomorrow, and how much?" };

export { FALLBACK, suggestions, welcome };

/** What Mitra's help answers rest on. */
export const HELP_BASIS = "From VyapaarMate's own help, on this phone.";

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
  /** An answer from VyapaarMate's help: a guide on the website, and whether a person may be needed. */
  help?: { href?: string; link?: string; person: boolean };
}

/** Answers a question from the shop's records on this phone. */
export function answer(question: string, scope: Scope): Answer {
  const a = answerQuestion(question, scope);
  if (!a.topic || !a.text) return NONE;
  return fromRecords(a, scope);
}

const NONE: Answer = { intent: null, title: "", text: FALLBACK, basis: BASIS.none, kind: "none" };

/** Who answers a message: this phone (small talk, the shop's numbers), or the server's model, with the numbers answer kept for when it can't. */
export type Reply = { by: "phone"; answer: Answer; chat?: boolean } | { by: "server"; fallback: Answer | null };

export function reply(question: string, scope: Scope, opts: { remote: boolean; last?: LastTurn | null }): Reply {
  const r = replyTo(question, scope, opts);
  switch (r.kind) {
    case "chat":
      return { by: "phone", chat: true, answer: { intent: null, title: "", text: r.text, basis: "" } };
    case "local":
    case "help":
      return { by: "phone", answer: fromHere(r, scope) };
    case "model":
      return { by: "server", fallback: r.fallback ? fromHere(r.fallback, scope) : null };
    case "none":
      return { by: "phone", answer: NONE };
  }
}

function fromHere(h: Here, scope: Scope): Answer {
  if (h.kind === "local") return fromRecords(h.answer, scope);
  return { intent: null, title: h.title, text: h.text, basis: HELP_BASIS, help: { href: h.href, link: h.link, person: h.person } };
}

function fromRecords(a: MitraAnswer, scope: Scope): Answer {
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

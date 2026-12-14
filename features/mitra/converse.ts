import { answerFor, type MitraAnswer } from "./answer";
import { smallTalk } from "./chat";
import type { Scope } from "./engine";
import { needsThinking, periodIn, understand, type Topic } from "./understand";

/**
 * Who answers a message, the same on the website and the phone:
 * - small talk (hello, thanks, who are you): Mitra's own replies, on the device, free;
 * - a question about the shop's numbers: the shop's own records, on the device, exact and free;
 * - a question that needs thinking (why, advice, writing) or that the rules don't place: the
 *   language model on the server, when the shop is signed in. If the model can't answer, the
 *   numbers answer is shown where there is one.
 * A short follow-up that names only a day ("and yesterday?", "ninna?") asks the last question
 * again for that day.
 */

export type Reply =
  | { kind: "chat"; text: string }
  | { kind: "local"; answer: MitraAnswer }
  | { kind: "model"; fallback: MitraAnswer | null }
  | { kind: "none" };

/** The conversation's last turn: what it answered and the words of the answer. */
export interface LastTurn {
  topic?: Topic | null;
  answer: string;
}

const words = (q: string) => q.trim().split(/\s+/).filter(Boolean).length;

export function replyTo(question: string, scope: Scope, opts: { remote: boolean; last?: LastTurn | null }): Reply {
  const kind = scope.world.shops[scope.shopId]?.kind;
  // "Okay" after the model asked something is an answer to its question.
  const followUp = opts.remote && !!opts.last && /\?\s*$/.test(opts.last.answer);
  const chat = smallTalk(question, { kind, followUp });
  if (chat) return { kind: "chat", text: chat.text };

  let u = understand(question);
  if (!u.topic && opts.last?.topic && words(question) <= 6) {
    const period = periodIn(question);
    if (period) u = { ...u, topic: opts.last.topic, period };
  }
  const local = u.topic ? answerFor(u, scope) : null;
  const placed = local && local.topic && local.text ? local : null;
  if (placed && !(opts.remote && needsThinking(question))) return { kind: "local", answer: placed };
  if (opts.remote) return { kind: "model", fallback: placed };
  return placed ? { kind: "local", answer: placed } : { kind: "none" };
}

import { supportReply, type SupportReply } from "../support/mitra";
import { answerFor, type MitraAnswer } from "./answer";
import { opening, scriptLang, SECRET_REPLY, smallTalk, UNCLEAR_REPLY } from "./chat";
import type { Scope } from "./engine";
import { needsThinking, periodIn, understand, type Topic } from "./understand";

/**
 * Who answers a message, the same on the website and the phone (docs/mitra.md, Replies):
 * - a sign-in code, PIN, password, or card, bank or Aadhaar number: a warning, and the message goes
 *   nowhere;
 * - small talk (hello, thanks, who are you), or a message with no words: Mitra's own replies;
 * - a problem that needs a person (safety, fraud, account access, legal): what to do first, and Help;
 * - a question about the shop's numbers: the shop's own records, exact;
 * - how to do something in VyapaarMate ("how do I add an item", "add a staff phone"), or something
 *   not working: VyapaarMate's own help (features/support), with Help when a person may be needed;
 * - a question that needs thinking (why, advice, writing), or one nothing here places: the language
 *   model on the server, when the shop is signed in, with the answer from here kept for when it can't.
 * All but the last are worked out on the device, with no network and no question from the plan.
 * A short follow-up that names only a day ("and yesterday?", "ninna?") asks the last question
 * again for that day.
 */

export interface HelpAnswer {
  kind: "help";
  text: string;
  /** What it is about, in a few words. */
  title: string;
  /** The help entry it came from, or null for a problem with no entry. */
  entry: string | null;
  /** A help-centre page with more (a website path), and its link words. */
  href?: string;
  link?: string;
  /** A person from VyapaarMate support may be needed: show the way to Help. */
  person: boolean;
}

/** An answer worked out on the device. */
export type Here = { kind: "local"; answer: MitraAnswer } | HelpAnswer;

export type Reply = { kind: "chat"; text: string } | Here | { kind: "model"; fallback: Here | null } | { kind: "none" };

/** The conversation's last turn: what it answered and the words of the answer. */
export interface LastTurn {
  topic?: Topic | null;
  answer: string;
}

const words = (q: string) => q.trim().split(/\s+/).filter(Boolean).length;

const any =
  (...res: RegExp[]) =>
  (t: string) =>
    res.some((re) => re.test(t));

/**
 * Codes, PINs, passwords and card, bank or Aadhaar numbers: never sent to the server, never kept.
 * A postal PIN code, an order number, an amount or a phone number is not a secret.
 */
const SECRET = any(
  /\b(otp|one[- ]time (code|password)|verification code|sign[- ]?in code|login code|upi pin|atm pin|mpin|m-pin|cvv|cvc|pin)\b(?! ?codes?\b)\D{0,20}\d{3,8}\b/,
  /\b(password|passcode|passwd|pwd)\b\s*(is|:|=|-)?\s*\S{3,}/,
  /(?<![\d₹,.])\d{4}[ -]\d{4}[ -]\d{4}(?:[ -]\d{1,7})?(?![\d,])/,
  /(?<![\d₹,.])\d{12,19}(?![\d,])/,
  /\b(account|a\/c|acct|acc) (no|number|num)\b\D{0,12}\d{9,18}\b/,
  /\b(aadhaa?r|adhaa?r|pan card|pan number|ifsc)\b\D{0,12}[\da-z]{4,}/,
  /(ఓటీపీ|ఓటిపి|పిన్|పాస్‌వర్డ్|పాస్వర్డ్|పాస్ వర్డ్|ఆధార్)\D{0,20}\S*\d/,
  /(ओटीपी|पिन|पासवर्ड|आधार)\D{0,20}\S*\d/,
  /(पासवर्ड|పాస్‌వర్డ్|పాస్వర్డ్)\s*\S{3,}/
);

export function secretIn(message: string) {
  return SECRET(message.normalize("NFC").toLowerCase().replace(/\s+/g, " "));
}

/** A how-to or an ask to do something in the app: VyapaarMate's help answers it before the numbers do. */
const HOW_TO = any(
  /\b(how (do|can|should|will) (i|we|you|customers?)|how to|where (do|can|is|are) (i|we|the)|steps to|way to|is there a way)\b/,
  /^(please |pls |plz |kindly )?(add|change|update|edit|set|set up|turn|switch|delete|remove|cancel|accept|reject|mark|print|connect|refund|pause|upgrade|downgrade|enable|disable|share|show me how)\b/,
  /\b(kaise|kaisay|kese)\b/,
  /\b(ela|elaa) (cheyali|cheyyali|marchali|pettali|add cheyali)\b/,
  /ఎలా చేయాలి|ఎలా మార్చాలి|ఎలా పెట్టాలి/,
  /कैसे (करें|करूँ|करूं|बदलें|जोड़ें|डालें|बनाएं|बनाये)/
);
/** A complaint about VyapaarMate itself ("worst app"), not about what sells worst. */
const ABOUT_US = /\b(app|application|service|support|vyapaarmate|mitra|website|software)\b/;
/** Writing a message or post is the model's work, not a help answer. */
const WRITING = /\b(write|draft|compose|caption|poster|translate)\b|రాసి|రాయండి|लिख/;

/** Where to go when a person is needed, said in the Ask screen's own words. */
const PERSON_LINE: Partial<Record<NonNullable<SupportReply["reason"]>, string>> = {
  person: "Open Help and write to a person from VyapaarMate support. They reply within 24 hours",
  safety: "I'm sorry this happened. Open Help and send this to a person from VyapaarMate support",
  fraud: "Don't share your sign-in code, UPI PIN or card details with anyone; VyapaarMate never asks for them. Open Help and send this to a person from VyapaarMate support",
  account: "Open Help and send this to a person from VyapaarMate support, and don't share your sign-in code with anyone",
  legal: "A person from VyapaarMate support handles this: open Help and send it to them. You can also raise a formal complaint with our grievance officer"
};

const sentence = (s: string) => (/[.?।]$/.test(s) ? s : `${s}.`);

function fromHelp(r: SupportReply): HelpAnswer {
  const line = r.handoff === "now" ? (r.reason && PERSON_LINE[r.reason]) || r.note || "" : r.note || "";
  const text = [r.text, line].filter(Boolean).map(sentence).join(" ");
  return { kind: "help", text, title: r.title, entry: r.entry, ...(r.href ? { href: r.href, link: r.link } : {}), person: r.handoff !== "none" };
}

export function replyTo(question: string, scope: Scope, opts: { remote: boolean; last?: LastTurn | null }): Reply {
  // Before anything else, and before anything can leave the device.
  if (secretIn(question)) return { kind: "chat", text: SECRET_REPLY[scriptLang(question)] };
  if (!/\p{L}/u.test(question)) return { kind: "chat", text: UNCLEAR_REPLY };

  const kind = scope.world.shops[scope.shopId]?.kind;
  // "Okay" after the model asked something is an answer to its question.
  const followUp = opts.remote && !!opts.last && /\?\s*$/.test(opts.last.answer);
  const chat = smallTalk(question, { kind, followUp });
  if (chat) return { kind: "chat", text: chat.text };

  const help = supportReply(question, "owner");
  if (help.handoff === "now") return fromHelp(help);

  let u = understand(question);
  if (!u.topic && opts.last?.topic && words(question) <= 6) {
    const period = periodIn(question);
    if (period) u = { ...u, topic: opts.last.topic, period };
  }
  const numbers = u.topic ? answerFor(u, scope) : null;
  const placed = numbers && numbers.topic && numbers.text ? numbers : null;
  const t = question.toLowerCase();
  const helps = !WRITING.test(t) && (help.entry !== null || help.reason === "bug" || help.reason === "money" || help.reason === "upset");
  const howTo = helps && (HOW_TO(t) || (help.reason === "upset" && ABOUT_US.test(t)));
  // A how-to goes to the help; otherwise the shop's numbers win, and the help answers what they don't.
  const here: Here | null = howTo || (helps && !placed) ? fromHelp(help) : placed ? { kind: "local", answer: placed } : null;

  // Why, advice and plans go to the model when it is there; a how-to stays with the help. How to
  // grow is answered from the shop's own grow plan, the same as the Today board shows.
  if (here && (u.topic === "grow" || !(opts.remote && needsThinking(question) && !howTo))) return here;
  if (opts.remote) return { kind: "model", fallback: here };
  return here ?? { kind: "none" };
}

/** Mitra's first message, before any question: in the app's language, with today's sales from the shop's records. */
export function welcome(scope: Scope, lang: string) {
  const l = lang === "te" || lang === "hi" ? lang : "en";
  const today = answerFor({ topic: "sales", period: "today", script: l === "en" ? "latin" : l }, scope);
  const line = l === "en" ? (today.text.split(/(?<=\.) /)[0] ?? "") : today.local ? `${today.local}${l === "hi" ? "।" : "."}` : "";
  const hour = new Date(scope.now + 330 * 60_000).getUTCHours();
  return opening(l, hour, line);
}

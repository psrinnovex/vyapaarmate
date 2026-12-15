import { scriptOf, understand } from "../mitra/understand";
import type { TicketMessage } from "../sync/model";
import { ENTRIES, type Asker, type Reason } from "./knowledge";

/**
 * Mitra on Help: answers customers and business owners from VyapaarMate's own help
 * (features/support/knowledge.ts) and decides when a person from VyapaarMate support is needed.
 * Rules, not a model: the same question always gets the same answer, nothing is made up, and
 * mitra.test.ts measures it against labeled questions. It never decides a refund or a dispute;
 * those go to a person, with the conversation so far.
 *
 * - "now": a person is needed (safety, fraud, account access, legal, or the asker asked for one);
 *   Mitra doesn't try to answer.
 * - "offer": Mitra answers, and offers a person (a money or order problem a shop has to fix, a
 *   fault, an upset asker, a question it can't place, the same problem again).
 * - "none": answered; a person is still one tap away on every Help screen.
 */

export type { Asker, Reason } from "./knowledge";
export type Handoff = "none" | "offer" | "now";

export interface SupportReply {
  /** What Mitra says. */
  text: string;
  /** The line about a person, shown with the Send to a person button (offer and now). */
  note?: string;
  /** The help entry the answer came from, or null. */
  entry: string | null;
  /** What it is about, in a few words: the ticket's subject. */
  title: string;
  href?: string;
  link?: string;
  handoff: Handoff;
  reason?: Reason;
}

const any =
  (...res: RegExp[]) =>
  (t: string) =>
    res.some((re) => re.test(t));

const lastOf = <T,>(list: T[], test: (x: T) => boolean) => [...list].reverse().find(test);

const clean = (q: string) => q.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

// ---------- when a person is needed straight away ----------

const DANGER = any(
  /\b(harass(ed|ing|ment)?|threat(en(ed|ing)?)?|abus(e|ed|ive|ing)|assault(ed)?|molest(ed)?|misbehav(e|ed|ing|iour|ior)|touched me|touch(ed|ing) my (body|hand|arm|chest|back)|grabb?(ed|ing) (me|my)|pushed me|slapped|punched|kicked me|hit me|beat me|attacked|stalk(ed|ing)?|followed me|keeps? (calling|messaging|texting|following) me|grop(ed|ing)|inappropriate(ly)?|indecent|obscene|vulgar|sexual|eve[- ]?teas\w*|unsafe|violence|violent)\b/,
  /బెదిరి|వేధి|కొట్ట/,
  /धमकी|परेशान कर|छेड़|मारा|बदतमीज/,
  /\b(dhamki|chhed|chhedkhani|badtameez|bedirinch)\b/
);
const SICK = any(
  /\b(food pois\w*|poison\w*|poision\w*|posion\w*|poisning|fell ill|got sick|(made|making|make) (me|us|him|her|them|my \w+) (sick|ill|unwell)|(feel(ing)?|felt|am|was|became) (sick|ill|unwell)(?! of| and tired)|sick after|ill after|unwell after|vomit(ed|ing)?|throw(ing|n)? up|threw up|fever after|diarr?hoea|diarrhea|hospital(ised|ized)?|allergic reaction|allergy attack|reaction after|rash(es)?|hives|swell(ing|ed)|swollen|anaphyla\w*|(can'?t|couldn'?t) breathe|breathing (problem|trouble|difficulty)|stomach (pain|ache|upset|cramps?|issues?|problems?|bug|infection)|stomach ?ache|cramps|nause(a|ous)|fever (after|from|since)|dysentery|loose motions?|food (made|gave) (me|us))\b/,
  /\b(insects?|cockroach(es)?|worms?|hairs?|glass|plastic|lizard|fly|flies|maggots?|fungus|mould|mold|metal|wire|stones?|nails?|staples?|blade|rubber|thread|bandage|rat|mouse|ants)\b\s+(was |were |piece )?(in|inside)\b/,
  /\b(mou?ldy?|moldy|fung(us|al))\b/,
  /\b(found|there was|there were) (a |an |some |small |big |piece of |pieces of )*(insects?|cockroach(es)?|worms?|hairs?|glass|plastic|lizard|fly|flies|maggots?|fungus|mould|mold|metal|wire|stones?|nails?|staples?|blade|rubber|thread|bandage|rat|mouse|ants)\b/,
  /\b(stale|rotten|expired|spoiled|smell(ed|s)? bad)\b.*\b(food|milk|meat|chicken|curd|item|product)\b/,
  /వాంతి|అనారోగ్య|పురుగు|ఆసుపత్రి/,
  /उल्टी|बीमार|कीड़ा|कीड़े|अस्पताल|बासी/,
  /\b(ulti|bimar|beemar|keeda|keede|vanti|purugu|aspatal)\b/
);
const FRAUD = any(
  /\b(fraud|scam(med|mer)?|cheat(ed|ing|er)?|fake|forged|phishing|duped|conned)\b/,
  /\b(someone|somebody|a (man|person|caller)|they|he|she) (called|asked|messaged)\b.*\b(otp|code|pin|password|card)\b/,
  /\basked (me )?(for )?(my )?(otp|upi pin|pin|card number|cvv|password)\b/,
  /\b(unless|asked me to|asking me to|told me to|wants? me to) (share|send|tell|give|forward) (the |my |your |a )?(otp|code|pin|upi pin|cvv|card)\b/,
  /\bwill be (blocked|suspended|closed|deactivated|disabled) (unless|if (i|you) (don'?t|do not))\b/,
  /\b(posing as|pretend(s|ing|ed)? to be|impersonat\w*|claim(s|ing|ed)? to be from|says? (he|she|they) (is|are) from)\b/,
  /\b(link|message|sms|call|whatsapp)\b.*\b(claim|win|won|prize|lottery|kyc|verify your)\b/,
  /\bscan (a |the |this |their |his |her )?qr( code)? (to )?(receive|get|claim)\b/,
  /\b(is|was) (this|it|that) (really |actually )?(from you|from vyapaarmate|genuine|legit|real or fake)\b/,
  /\b(call|calls|called|caller|message|sms|whatsapp)\b.*\b(asking|asked|wants?|wanted)\b.*\b(otp|code|pin|password|cvv|card)\b/,
  /మోసం/,
  /धोखा|ठग/,
  /\b(dhokha|thag|thagi|mosam)\b/
);
const LEGAL = any(/\b(consumer court|consumer forum|consumer helpline|legal notice|lawyer|advocate|sue|lawsuit|police|fir|cyber ?crime|(consumer|high|district|civil|supreme) court|go to court|take (you|this|it|them) to court|court case|(legal|police|court|tax|gst|government|govt|fssai|municipal) notice|notice from (the )?(police|court|gst|tax|income tax|government|govt|fssai|municipal|department|lawyer)|show cause|summons|raid(ed)?|(food|food safety|fssai|health|municipal|labour|tax|gst) (inspector|inspection|officer)|(gst|tax|income tax|fssai|municipal|labour) (department|demand))\b/, /పోలీస్|కోర్టు/, /पुलिस|अदालत|कोर्ट|वकील/);
const ACCOUNT = any(
  /\b(someone|somebody)( else)? (has |is |was )?(order(ed|ing)|plac(ed|ing)|us(ed|ing)|logged|signed|book(ed|ing))\b.*\bmy (number|phone|phone number|account|name)\b/,
  /\b(orders?|bookings?) (that )?i (never|didn'?t|did not) (place|placed|make|made|book|booked)\b/,
  /\b(hack(ed|er)?|someone else (is )?(using|logged|signed)|not me|i didn'?t (place|make|order)|unauthori[sz]ed|account (is |was |got |has been )?(blocked|suspended|disabled|locked|banned|deactivated)|shop (is |was |got |has been )?(blocked|suspended|disabled|banned|removed|taken down)|can'?t (get into|access) (my )?(shop |business |own )?account|locked out|lost access|still (has|have) access|someone (has )?(changed|updated|removed) (my )?(number|phone|email|password|bank|upi|details|prices)|(old|former|ex)[- ]?(staff|manager|employee|worker|partner|cashier)\b.*\b(access|logged|login|changing|changed|using|still)\b)\b/
);
const PERSON = any(
  /\b(human|real person|a person|live (chat|agent|person)|(support|human|live|customer care|an) agent|executive|customer care|customer support|support team|someone from (support|vyapaarmate|your team)|talk to (someone|somebody|support|you|a)|speak (to|with) (someone|somebody|support|a)|call me( back)?|callback|call back|connect me|transfer me|your team|your manager|(the|a) manager please)\b/,
  /మనిషి|ఎవరితోనైనా మాట్లాడ|సపోర్ట్ టీమ్/,
  /इंसान|किसी से बात|बात करा|एजेंट/,
  /\b(insaan|insan|kisi se baat|baat karni|baat karao|manishi|matladali|matladaali)\b/
);

// ---------- when a person is offered ----------

const MONEY_LOST = any(
  /\b(charged (twice|double|again|extra|more|wrong)|overcharged|extra (money|amount|charged)|wrong amount|money (is |was )?(gone|lost|cut|deducted|debited)|(amount|money|payment) (deducted|debited)|not refunded|refund (not|never|still) |no refund|didn'?t get (my )?(money|refund)|haven'?t (got|received) (my )?(money|refund))\b/,
  /డబ్బులు కట్|డబ్బులు పోయ|రిఫండ్ రాలేదు/,
  /पैसे कट|पैसा कट|रिफंड नहीं|पैसे वापस नहीं/,
  /\b(paise kat|paisa kat|refund nahi|dabbulu poy|refund raledu)\b/
);
const BUG = any(
  /\b(not working|doesn'?t work|isn'?t working|won'?t (open|load|work)|stopped working|error|crash(es|ed|ing)?|stuck|frozen|freez(es|ing)|blank (screen|page)|white screen|not loading|not (printing|connecting|syncing|updating|sending|saving|opening|going|reaching|delivered)|keeps (loading|closing|crashing)|bug|glitch|broken|can'?t (open|log ?in|sign ?in|add|save|upload)|unable to|failed to)\b/,
  /పని చేయ(డం )?లేదు|పనిచేయడం లేదు/,
  /काम नहीं (कर|हो)|नहीं चल रहा|खुल नहीं/,
  /\b(kaam nahi|kam nahi|nahi chal raha|pani cheyyatledu|pani cheyadam ledu|open avvatledu)\b/
);
const UPSET = any(
  /\b(worst|useless|pathetic|terrible|horrible|disgusting|ridiculous|nonsense|rubbish|fed up|sick (of|and tired)|tired of|frustrat(ed|ing)|angry|annoyed|very bad|so bad|third class|waste of)\b/,
  /చెత్త/,
  /बकवास|घटिया|बेकार/,
  /\b(bakwas|ghatiya|bekar|chetta|chettha)\b/
);
const STUCK = any(
  /\b(didn'?t help|did not help|not helpful|doesn'?t help|that'?s not (it|what i asked|my (problem|question))|not my (problem|question)|still (not|no|waiting|the same|same|happening)|same (problem|issue)|again|already (did|tried|done)|i tried|tried that|nope|no it didn'?t)\b/
);
const THANKS = any(/^(ok(ay)?|thanks?|thank you|thx|great|got it|done|fine|cool|super|nice|helpful|that helped|it worked|solved)( (thanks?|thank you|so much|a lot|mitra))?[ .]*$/, /^(dhanyavaad|dhanyavad|shukriya|thanku|thank u)[ .]*$/, /ధన్యవాదాలు|థాంక్స్/, /धन्यवाद|शुक्रिया/);
const GREETING = any(/^(hi|hii+|hello|hey|namaste|namaskar(am)?|good (morning|afternoon|evening)|mitra)[ ,.]*(mitra|there)?[ .]*$/, /^(నమస్తే|నమస్కారం|హాయ్)$/, /^(नमस्ते|नमस्कार|हेलो)$/);

/** Answers about money a shop holds: "still not" after one of them is a money problem for a person. */
const MONEY_ENTRIES = new Set(["c-paid-twice", "c-payment-failed", "c-paid-waiting", "c-refund", "o-paid-twice"]);

/** Ticket priority for a reason: money, safety, fraud, account and legal problems first. */
export function priorityOf(reason: Reason | undefined): "HIGH" | "MEDIUM" {
  return reason === "safety" || reason === "fraud" || reason === "account" || reason === "legal" || reason === "money" ? "HIGH" : "MEDIUM";
}

const NOTE: Record<Reason, string> = {
  person: "I'll pass this chat to a person from VyapaarMate support. They reply here within 24 hours",
  safety: "I'm sorry this happened. This needs a person from VyapaarMate support, so send them this chat",
  fraud: "Don't share your sign-in code, UPI PIN or card details with anyone; VyapaarMate never asks for them. Send this chat to a person from support so they can look into it",
  account: "A person from VyapaarMate support needs to check this with you. Send them this chat, and don't share your sign-in code with anyone",
  legal: "A person from VyapaarMate support handles this. You can also raise a formal complaint with our grievance officer",
  money: "If the money still isn't back, a person from support can follow it up with the shop",
  order: "A person from support can follow this up with the shop",
  bug: "If it still doesn't work, a person from support can look into it",
  upset: "I'm sorry about this. A person from support can take it from here",
  stuck: "Sorry I couldn't sort it out. A person from support can take it from here",
  unknown: "A person from VyapaarMate support can answer this",
  language: "A person from support can also reply in Telugu, Kannada or Hindi"
};

/** Why a chat was handed to a person, in a few words (ticket subjects, the team's inbox). */
export const TITLE: Record<Reason, string> = {
  person: "Asked for a person",
  safety: "Health or safety problem",
  fraud: "Possible fraud",
  account: "Account access",
  legal: "Legal or police matter",
  money: "Money problem",
  order: "Problem with an order",
  bug: "Something isn't working",
  upset: "Unhappy with the service",
  stuck: "Mitra's answer didn't help",
  unknown: "Question for support",
  language: "Wants support in their language"
};

/** What Mitra says first, before any question. */
export function greeting(asker: Asker) {
  return asker === "owner"
    ? "I'm Mitra, VyapaarMate's assistant. Ask about orders, payments, your menu, staff, plans or settings; a person from VyapaarMate support takes over whenever you need one"
    : "I'm Mitra, VyapaarMate's assistant. Ask about an order, a payment, a refund, a booking or your account; a person from VyapaarMate support takes over whenever you need one";
}

const CAN = {
  customer: "I can answer about orders, payments, refunds, bookings, your account and messages from shops",
  owner: "I can answer about orders, payments, your menu, staff, plans, settings and your shop's numbers"
} as const;

function handOver(reason: Reason, extra?: string): SupportReply {
  const text = reason === "safety" ? (extra ?? "") : "";
  return { text, note: NOTE[reason], entry: null, title: TITLE[reason], handoff: "now", reason, ...(reason === "legal" ? { href: "/complaints", link: "Raise a complaint" } : {}) };
}

/**
 * Mitra's reply to one message. `earlier` is Mitra's replies so far in this chat, oldest first: the
 * same problem twice, or "that didn't help", brings in a person.
 */
export function supportReply(question: string, asker: Asker, earlier: SupportReply[] = []): SupportReply {
  const t = clean(question);
  if (!t || GREETING(t)) return { text: greeting(asker), entry: null, title: TITLE.unknown, handoff: "none" };
  if (THANKS(t)) return { text: "Glad that helped. Ask anything else here", entry: null, title: earlier.at(-1)?.title ?? TITLE.unknown, handoff: "none" };

  if (DANGER(t)) return handOver("safety", "If you are in danger, call 112 first");
  if (SICK(t)) return handOver("safety", "If someone is unwell, see a doctor first");
  if (FRAUD(t)) return handOver("fraud");
  if (LEGAL(t)) return handOver("legal");
  if (ACCOUNT(t)) return handOver("account");
  if (PERSON(t)) {
    const last = earlier.at(-1);
    return { ...handOver("person"), title: last?.entry ? last.title : TITLE.person };
  }

  const entry = ENTRIES.find((e) => e.for.includes(asker) && e.test(t));
  const script = scriptOf(t);
  const again = !!entry && earlier.some((r) => r.entry === entry.id);
  if (!entry) {
    const before = lastOf(earlier, (r) => !!r.entry);
    if (before && STUCK(t)) {
      // "Still not received" after a money answer is a money problem; anything else, Mitra's answer didn't help.
      const reason: Reason = before.reason === "money" || MONEY_ENTRIES.has(before.entry!) ? "money" : "stuck";
      return { text: "", note: reason === "money" ? "Since it still isn't sorted, a person from support should follow it up with the shop" : NOTE.stuck, entry: null, title: before.title, handoff: "now", reason };
    }
    if (MONEY_LOST(t)) return { text: CAN[asker], note: NOTE.money, entry: null, title: TITLE.money, handoff: "offer", reason: "money" };
    if (BUG(t))
      return {
        text: "Sorry about that. Close and open the app or the page again, and check the internet connection",
        note: NOTE.bug,
        entry: null,
        title: TITLE.bug,
        handoff: "offer",
        reason: "bug"
      };
    if (UPSET(t)) return { text: "", note: NOTE.upset, entry: null, title: TITLE.upset, handoff: "offer", reason: "upset" };
    if (script !== "latin") return { text: `${CAN[asker]}. I read Telugu and Hindi only a little so far`, note: NOTE.language, entry: null, title: TITLE.language, handoff: "offer", reason: "language" };
    return { text: `I can't answer that from VyapaarMate's help. ${CAN[asker]}`, note: NOTE.unknown, entry: null, title: TITLE.unknown, handoff: "offer", reason: "unknown" };
  }
  const base = { text: entry.answer, entry: entry.id, title: entry.title, ...(entry.href ? { href: entry.href, link: entry.link } : {}) };
  // The order matters: the same problem again, then what the asker says about it, then the entry's own offer.
  const reason: Reason | undefined = again
    ? "stuck"
    : MONEY_LOST(t) || (entry.id === "c-refund" && /\b(not|never|still|no|didn'?t|haven'?t)\b|రాలేదు|नहीं|\b(nahi|raledu)\b/.test(t))
      ? "money"
      : UPSET(t)
        ? "upset"
        : BUG(t) && entry.offer !== "money"
          ? "bug"
          : (entry.offer ?? (script !== "latin" ? "language" : undefined));
  return reason ? { ...base, note: NOTE[reason], handoff: "offer", reason } : { ...base, handoff: "none" };
}

/** A question about the shop's own numbers, not a problem: Help answers it from the shop's records. */
export function numbersQuestion(question: string) {
  return !!understand(question).topic && !/\b(not|never|no|problem|issue|wrong|error|complain\w*|refund\w*|help)\b|n't\b/i.test(question);
}

/** The rules' own copy of what Mitra said, for the ticket: the same words on every device and the server. */
export function transcriptLine(question: string, asker: Asker, earlier: SupportReply[]): { reply: SupportReply; line: string } {
  const reply = supportReply(question, asker, earlier);
  // An owner's question about their shop's numbers is answered from the shop's records, not from help.
  if (asker === "owner" && reply.reason === "unknown" && numbersQuestion(question)) return { reply, line: "Answered from the shop's own records" };
  return { reply, line: [reply.text, reply.note].filter(Boolean).join(". ") || reply.title };
}

/** The most serious reason in a chat: what the ticket is about and how fast it is answered. */
const SEVERITY: Reason[] = ["safety", "fraud", "account", "legal", "money", "order", "bug", "upset", "stuck", "person", "language", "unknown"];

export interface Handover {
  subject: string;
  reason: Reason;
  priority: "HIGH" | "MEDIUM";
  thread: TicketMessage[];
}

/**
 * The ticket for a chat handed to a person: the asker's messages with Mitra's replies worked out
 * again by the rules (a device can't put words in Mitra's mouth), the most serious reason, and a
 * subject from the problem.
 */
export function handover(asked: string[], asker: Asker, from: { by: "shop" | "customer"; name: string }, at: number, detail = ""): Handover {
  const replies: SupportReply[] = [];
  const thread: TicketMessage[] = [];
  for (const raw of asked) {
    const question = raw.replace(/\s+/g, " ").trim().slice(0, 300);
    if (!question) continue;
    const { reply, line } = transcriptLine(question, asker, replies);
    replies.push(reply);
    thread.push({ by: from.by, name: from.name, text: question, at }, { by: "mitra", name: "Mitra", text: line, at });
  }
  // What the asker adds when sending counts too: an urgent problem written only there is urgent. It
  // goes in the thread as their own message (the rules add it), with no reply from Mitra.
  const note = detail.replace(/\s+/g, " ").trim().slice(0, 300);
  const added = note ? supportReply(note, asker, replies) : null;
  const all = added ? [...replies, { ...added, ...(added.reason === "unknown" ? { reason: undefined } : {}) }] : replies;
  const reasons = all.map((r) => r.reason).filter((r): r is Reason => !!r);
  const reason = SEVERITY.find((r) => reasons.includes(r)) ?? "person";
  const subject = lastOf(all, (r) => r.reason === reason)?.title ?? lastOf(all, (r) => !!r.entry)?.title ?? TITLE[reason];
  return { subject: subject.slice(0, 80), reason, priority: priorityOf(reason), thread };
}

/** Questions to start with on Help. */
export function starters(asker: Asker): string[] {
  return asker === "owner"
    ? ["A customer paid but it isn't showing", "New orders aren't ringing", "Change my plan", "Add a staff phone"]
    : ["I paid but the order says waiting", "When do I get my refund", "Change my booking", "I didn't get the code"];
}

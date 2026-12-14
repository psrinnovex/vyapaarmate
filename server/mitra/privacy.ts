/**
 * What Mitra keeps back from the language model (docs/mitra.md, Privacy). The model needs the
 * shop's numbers, not who its customers are or how to reach them, so:
 * - phone numbers, emails, UPI IDs and long ID numbers (Aadhaar, card, bank account) are hidden in
 *   every piece of free text that is sent: the facts, the question and the earlier messages;
 * - customers' names are sent as tags ([C1], [C2]) and the tags are turned back into names in the
 *   answer, on our server, so the owner reads names and the model never sees them.
 */

// Not inside a longer number or an amount ("₹1,25,000", "12.50"), but a comma or full stop after is fine.
const B = String.raw`(?<!\d|₹|\d[,.])`;
const A = String.raw`(?!\d|[,.]\d)`;

const HIDE: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  [/[\w.-]{2,}@[a-z]{2,}\b/gi, "[UPI ID]"],
  // Card, Aadhaar and account numbers: 11 to 19 digits, or groups of four.
  [new RegExp(String.raw`${B}\d{4}(?:[ -]\d{4}){2,3}${A}`, "g"), "[number]"],
  // Indian mobile numbers, with or without +91 or 0, with a space or dash in the middle.
  [new RegExp(String.raw`${B}(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}${A}`, "g"), "[phone]"],
  [new RegExp(String.raw`${B}\d{11,19}${A}`, "g"), "[number]"]
];

export function scrub(text: string) {
  return HIDE.reduce((t, [pattern, tag]) => t.replace(pattern, tag), text);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Customers' names and the tags the model sees instead, for one question. */
export class People {
  private names: string[] = [];

  /** The tag for a customer's name, the same tag each time for the same name. */
  tag(name: string) {
    const key = name.trim().toLowerCase();
    let i = this.names.findIndex((n) => n.toLowerCase() === key);
    if (i < 0) i = this.names.push(name.trim()) - 1;
    return `[C${i + 1}]`;
  }

  /** Puts tags in place of the names this question knows, longest names first, whole words only. */
  mask(text: string) {
    const order = this.names.map((name, i) => ({ name, i })).sort((a, b) => b.name.length - a.name.length);
    return order.reduce((t, { name, i }) => t.replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(name)}(?![\\p{L}\\p{M}\\p{N}])`, "giu"), `[C${i + 1}]`), text);
  }

  /** Puts the names back in the model's answer. */
  unmask(text: string) {
    return text.replace(/\[C(\d+)\]/g, (tag, n: string) => this.names[Number(n) - 1] ?? tag);
  }
}

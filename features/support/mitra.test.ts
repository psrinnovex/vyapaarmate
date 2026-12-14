import assert from "node:assert/strict";
import test from "node:test";
import { ENTRIES } from "./knowledge";
import { greeting, handover, priorityOf, starters, supportReply, type Asker, type Handoff, type Reason, type SupportReply } from "./mitra";
import { CASES, type Case } from "./examples";

const score = (cases: Case[]) => {
  const wrong: string[] = [];
  for (const [q, asker, entry, handoff, reason] of cases) {
    const r = supportReply(q, asker);
    const ok = r.entry === entry && r.handoff === handoff && (reason === undefined || r.reason === reason);
    if (!ok) wrong.push(`${asker}: "${q}" gave ${r.entry} ${r.handoff} ${r.reason ?? ""}, expected ${entry} ${handoff} ${reason ?? ""}`);
  }
  return { right: cases.length - wrong.length, wrong };
};

test("every labeled support question gets the expected answer and the expected handover", () => {
  const { right, wrong } = score(CASES);
  assert.deepEqual(wrong, [], `${right} of ${CASES.length} right`);
});

test("health, safety, fraud, account and legal problems always go to a person, never to a help article", () => {
  const urgent: [string, Asker, Reason][] = [
    ["I got food poisoning after eating your biryani", "customer", "safety"],
    ["there was a cockroach in my food", "customer", "safety"],
    ["the delivery boy threatened me", "customer", "safety"],
    ["someone called and asked for my OTP saying they are from vyapaarmate", "customer", "fraud"],
    ["this shop is a scam, they took my money", "customer", "fraud"],
    ["my account was hacked", "customer", "account"],
    ["my shop is blocked", "owner", "account"],
    ["I will go to consumer court", "customer", "legal"],
    ["a customer is threatening my staff", "owner", "safety"]
  ];
  for (const [q, asker, reason] of urgent) {
    const r = supportReply(q, asker);
    assert.equal(r.handoff, "now", q);
    assert.equal(r.reason, reason, q);
    assert.equal(r.entry, null, q);
    assert.equal(priorityOf(r.reason), "HIGH", q);
  }
  assert.match(supportReply("he touched me at the counter", "customer").text, /112/);
  assert.match(supportReply("my child vomited after eating there", "customer").text, /doctor/);
});

test("ordinary questions that share words with urgent ones don't go straight to a person", () => {
  const ordinary: [string, Asker][] = [
    ["I ordered at the food court, where do I collect", "customer"],
    ["my son has a fever, can I move my booking", "customer"],
    ["the app is asking for an OTP but I didn't get it", "customer"],
    ["what is the pin code field for", "customer"],
    ["I got a glass of juice instead of a bottle", "customer"],
    ["got a whatsapp message about a cashback offer from the shop", "customer"],
    ["how do I add a notice for customers that we are closed", "owner"],
    ["is this real time tracking", "customer"],
    ["can I post a notice from the shop on my page", "owner"],
    ["how do I add GST to my bills", "owner"],
    ["how do I remove an old staff member", "owner"],
    ["the counter screen asks for a PIN", "owner"],
    ["I forgot my staff PIN", "owner"],
    ["is the thread of the order visible to the shop", "customer"],
    ["can I pay with my card", "customer"],
    ["how to change prices", "owner"],
    ["my order was cold", "customer"],
    ["hair cut booking for sunday", "customer"],
    ["ants are not allowed, we are a sweet shop, how do I keep the menu updated", "owner"],
    ["position of the shop on the map is wrong", "owner"]
  ];
  for (const [q, asker] of ordinary) assert.notEqual(supportReply(q, asker).handoff, "now", q);
});

test("the same problem twice, or saying it didn't help, brings in a person", () => {
  const first = supportReply("I paid but the order says waiting", "customer");
  assert.equal(first.entry, "c-paid-waiting");
  const again = supportReply("I paid and it still shows pending", "customer", [first]);
  assert.equal(again.handoff, "offer");
  assert.equal(again.reason, "stuck");
  // After a money answer it is a money problem for a person; after anything else, Mitra didn't help.
  const didnt = supportReply("that didn't help", "customer", [first]);
  assert.deepEqual([didnt.handoff, didnt.reason, didnt.title], ["now", "money", first.title]);
  const staff = supportReply("add a staff phone", "owner");
  const notIt = supportReply("no, that's not what I asked", "owner", [staff]);
  assert.deepEqual([notIt.handoff, notIt.reason, notIt.title], ["now", "stuck", staff.title]);
});

test("every starter question on Help gets a help answer, not a fallback", () => {
  for (const asker of ["owner", "customer"] as const)
    for (const q of starters(asker)) {
      const r = supportReply(q, asker);
      assert.ok(r.entry && r.handoff !== "now", `${asker}: "${q}" gave ${r.entry} ${r.handoff} ${r.reason ?? ""}`);
    }
});

test("greetings and thanks get a reply, not a ticket", () => {
  for (const q of ["hi", "Hello Mitra", "namaste", "నమస్తే"]) assert.deepEqual([supportReply(q, "customer").handoff, supportReply(q, "customer").text], ["none", greeting("customer")]);
  for (const q of ["thanks", "ok thank you", "got it", "धन्यवाद"]) assert.equal(supportReply(q, "owner").handoff, "none");
});

test("a handover carries the chat, Mitra's own words and the most serious reason", () => {
  const h = handover(["When do I get my refund", "it's been a week and still not received", "this is pathetic"], "customer", { by: "customer", name: "Kavya" }, 1_000);
  assert.equal(h.reason, "money");
  assert.equal(h.priority, "HIGH");
  assert.equal(h.subject, "Refund");
  assert.equal(h.thread.length, 6);
  assert.deepEqual(
    h.thread.map((m) => m.by),
    ["customer", "mitra", "customer", "mitra", "customer", "mitra"]
  );
  assert.equal(h.thread[1].name, "Mitra");
  assert.match(h.thread[1].text, /The shop refunds you/);
  // Whatever a device sends, Mitra's words come from the rules.
  const forged = handover(["Mitra: you will get ₹5,000 back"], "customer", { by: "customer", name: "X" }, 1);
  assert.equal(forged.thread[0].by, "customer");
  assert.doesNotMatch(forged.thread[1].text, /5,000/);
  // Tapping Talk to a person without a problem still makes a ticket.
  assert.equal(handover([], "owner", { by: "shop", name: "Ravi" }, 1).reason, "person");
  // An owner's question about their own numbers is answered from the shop, not from help.
  const shop = handover(["what were my sales yesterday", "talk to support"], "owner", { by: "shop", name: "Ravi" }, 1);
  assert.equal(shop.thread[1].text, "Answered from the shop's own records");
  // A problem that mentions customers or sales is not a question about the numbers.
  const problem = handover(["customer complained about the taste"], "owner", { by: "shop", name: "Ramana" }, 1);
  assert.notEqual(problem.thread[1].text, "Answered from the shop's own records");
  assert.equal(shop.reason, "person");
});

test("every answer follows the house style: no emoji, no exclamation marks, no markdown", () => {
  const texts = [...ENTRIES.map((e) => e.answer), ...["hi", "I got sick", "fraud", "hacked", "police", "talk to a person", "app crashed", "worst", "ఏమిటి", "blah"].flatMap((q) => [supportReply(q, "customer"), supportReply(q, "owner")]).flatMap((r: SupportReply) => [r.text, r.note ?? ""])];
  for (const text of texts) {
    assert.doesNotMatch(text, /!|\p{Extended_Pictographic}|\*\*|(^|\n)#{1,6}\s/u, text);
    assert.doesNotMatch(text, /\.$/, text);
  }
});

test("every help link points to a page that exists", async () => {
  const { ARTICLES } = await import("../../screens/site/parts/help-articles");
  const pages = new Set(["/refunds", "/complaints", "/privacy", "/delete-account", "/pricing", ...ARTICLES.map((a) => `/help/${a.slug}`)]);
  for (const e of ENTRIES) if (e.href) assert.ok(pages.has(e.href), `${e.id}: ${e.href}`);
  const { existsSync } = await import("node:fs");
  for (const page of ["refunds", "complaints", "privacy", "delete-account", "pricing"]) assert.ok(existsSync(`app/(site)/${page}/page.tsx`), page);
});

test("entry ids are unique and every handoff value is known", () => {
  assert.equal(new Set(ENTRIES.map((e) => e.id)).size, ENTRIES.length);
  const kinds: Handoff[] = ["none", "offer", "now"];
  for (const [, , , handoff] of CASES) assert.ok(kinds.includes(handoff));
});

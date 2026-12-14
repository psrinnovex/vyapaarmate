import assert from "node:assert/strict";
import { test } from "node:test";
import { smallTalk } from "./chat";
import { understand } from "./understand";

const says = (message: string, opts?: Parameters<typeof smallTalk>[1]) => smallTalk(message, opts);

test("hello, how are you, thanks and bye are answered as conversation, in English", () => {
  for (const m of ["Hey 👋", "hi", "Hiii", "Hello Mitra", "hey there", "yo"]) assert.equal(says(m)?.intent, "hello", m);
  for (const m of ["How r u?", "how are you", "How are you doing today?", "whats up", "how is your day"]) assert.equal(says(m)?.intent, "how", m);
  for (const m of ["thanks", "Thank you so much!", "thx", "tq"]) assert.equal(says(m)?.intent, "thanks", m);
  for (const m of ["bye", "Good night", "see you later", "take care"]) assert.equal(says(m)?.intent, "bye", m);
  for (const m of ["ok", "Okay", "cool", "got it"]) assert.equal(says(m)?.intent, "ack", m);
  for (const m of ["Who are you?", "what is your name", "who made you"]) assert.equal(says(m)?.intent, "who", m);
  for (const m of ["Are you a bot?", "am I talking to a person", "are you human"]) assert.equal(says(m)?.intent, "human", m);
  for (const m of ["help", "What can you do?", "what can i ask"]) assert.equal(says(m)?.intent, "help", m);
});

test("it answers in the message's own language and script", () => {
  assert.equal(says("నమస్కారం")?.lang, "te");
  assert.equal(says("ఎలా ఉన్నారు?")?.lang, "te");
  assert.equal(says("ధన్యవాదాలు")?.lang, "te");
  assert.equal(says("नमस्ते जी")?.lang, "hi");
  assert.equal(says("आप कैसे हैं?")?.lang, "hi");
  assert.equal(says("धन्यवाद")?.lang, "hi");
  assert.equal(says("ela unnaru anna")?.lang, "te-latn");
  assert.equal(says("bagunnara")?.lang, "te-latn");
  assert.equal(says("kaise ho bhai")?.lang, "hi-latn");
  assert.equal(says("namaste ji")?.lang, "hi-latn");
  assert.equal(says("How r u?")?.lang, "en");
  assert.match(says("నమస్కారం")!.text, /^నమస్కారం\. నేను మిత్ర/);
  assert.match(says("आप कैसे हैं?")!.text, /^मैं ठीक हूँ/);
  assert.match(says("kaise ho")!.text, /^Main theek hoon/);
});

test("a greeting with a question is a question, not small talk", () => {
  for (const m of ["hi, sales today?", "Hello, how much did I sell today", "thanks, and yesterday?", "ok what is running low", "హాయ్ ఈరోజు అమ్మకాలు ఎంత", "help me write a WhatsApp message", "how much"]) {
    assert.equal(says(m), null, m);
  }
  // The question still reads as the same question once the greeting is there.
  assert.equal(understand("hi, sales today?").topic, "sales");
});

test("greetings answer each other: hello and how are you, thanks and bye, good morning", () => {
  assert.match(says("Hi Mitra, how are you?")!.text, /^Hello\. I'm doing well/);
  assert.match(says("good morning")!.text, /^Good morning\. I'm Mitra/);
  assert.match(says("thanks, bye")!.text, /^Happy to help\. Goodbye/);
  assert.match(says("good night")!.text, /^Good night\. Goodbye/);
});

test("after Mitra asks something, okay and yes are an answer to it, not small talk", () => {
  assert.equal(says("ok", { followUp: true }), null);
  assert.equal(says("yes", { followUp: true }), null);
  assert.equal(says("thanks", { followUp: true })?.intent, "thanks");
});

test("Mitra says it is an AI assistant and never claims to be a person", () => {
  for (const m of ["are you human", "నువ్వు మనిషివా", "क्या आप इंसान हैं", "kya tum insaan ho"]) assert.match(says(m)!.text, /AI/, m);
});

test("replies keep VyapaarMate's voice: no emoji, no exclamation marks", () => {
  const all = ["hi", "how are you", "thanks", "bye", "ok", "who are you", "are you a bot", "help", "నమస్కారం", "ఎలా ఉన్నారు", "नमस्ते", "कैसे हो", "ela unnaru", "kaise ho"];
  for (const kind of [undefined, "clinic", "salon", "kirana"] as const)
    for (const m of all) {
      const text = says(m, { kind })!.text;
      assert.doesNotMatch(text, /!|\p{Extended_Pictographic}/u, m);
    }
});

test("the help reply suggests questions Mitra answers exactly, for the kind of business", () => {
  assert.match(says("help", { kind: "clinic" })!.text, /how many patients today/);
  assert.match(says("help")!.text, /sales today/);
  for (const q of ["ఈరోజు అమ్మకాలు ఎంత", "ఈ వారం అమ్మకాలు", "ఎవరు డబ్బు ఇవ్వలేదు", "రద్దీ ఎప్పుడు ఉంటుంది", "आज कितनी बिक्री हुई", "इस हफ्ते की बिक्री", "किसने पैसे नहीं दिए", "भीड़ कब होती है"]) {
    assert.ok(understand(q).topic, `${q} is understood`);
  }
});

test("other Indian scripts go to the language model", () => {
  assert.equal(says("ವಣಕ್ಕಮ್"), null);
  assert.equal(says("வணக்கம்"), null);
});

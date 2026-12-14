import assert from "node:assert/strict";
import { test } from "node:test";
import { EXAMPLES } from "./examples";
import { understand } from "./understand";

const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(1)}%`;

test("Mitra understands every labeled question: what it is about and for when", () => {
  const misses = EXAMPLES.filter(([q, topic, period]) => {
    const got = understand(q);
    return got.topic !== topic || got.period !== period;
  }).map(([q, topic, period]) => `${q} -> ${understand(q).topic}/${understand(q).period}, want ${topic}/${period}`);
  assert.deepEqual(misses, [], `${pct(EXAMPLES.length - misses.length, EXAMPLES.length)} of ${EXAMPLES.length}`);
});

test("it tells the language of a question by its script", () => {
  assert.equal(understand("ఈరోజు అమ్మకాలు ఎంత?").script, "te");
  assert.equal(understand("आज कितनी बिक्री हुई?").script, "hi");
  assert.equal(understand("aaj kitna becha").script, "latin");
  assert.equal(understand("ಇಂದು ಮಾರಾಟ ಎಷ್ಟು").script, "other");
});

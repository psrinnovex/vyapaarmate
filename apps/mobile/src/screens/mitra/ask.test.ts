import { istDay } from "@shared/sync/model";
import { seedWorld } from "@shared/sync/seed";
import { answer, FALLBACK, reply, SPOKEN, SUGGESTED, suggestions, welcome } from "./ask";
import { addDays, hourSpan, hourWord, listWords, longDate, oneLine, rangeLong, rangeShort, share, shortDate, weekdayOf } from "./words";

const NOW = Date.parse("2026-12-01T11:00:00+05:30");

describe("words", () => {
  it("says days, hours and shares the way the boards do", () => {
    expect(longDate("2026-11-28")).toBe("Saturday 28 November");
    expect(shortDate("2026-11-03")).toBe("3 Nov");
    expect(rangeLong("2026-11-23", "2026-11-29")).toBe("23 to 29 November");
    expect(rangeLong("2026-11-30", "2026-12-06")).toBe("30 November to 6 December");
    expect(rangeShort("2026-11-30", "2026-12-06")).toBe("30 Nov to 6 Dec");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayOf("2026-11-28")).toBe(6);
    expect(hourWord(0)).toBe("12 am");
    expect(hourWord(12)).toBe("12 pm");
    expect(hourSpan(7, 9)).toBe("7 to 9 am");
    expect(hourSpan(11, 13)).toBe("11 am to 1 pm");
    expect(share(0.9)).toBe("9 in 10");
    expect(share(0.04)).toBe("1 in 25");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
    expect(oneLine(["About ₹3,000.", "Mondays run close to your other weekdays."])).toBe("About ₹3,000. Mondays run close to your other weekdays.");
    expect(oneLine(["", "Mondays run close to your other weekdays."])).toBe("Mondays run close to your other weekdays");
  });
});

describe("Ask, with the website's engine", () => {
  const world = seedWorld(NOW);
  const scope = { world, shopId: "s_sai", now: NOW };

  it("places the demo's questions and the spoken one", () => {
    expect(SUGGESTED.map((q) => answer(q, scope).intent)).toEqual(["prep", "regulars", "price"]);
    expect(answer(SPOKEN.q, scope).intent).toBe("prep");
    for (const kind of ["tiffin", "kirana", "salon", "clinic"] as const) for (const q of suggestions(kind)) expect(answer(q, scope).intent).not.toBeNull();
  });

  it("counts today exactly from the shop's orders and says what it answered", () => {
    const today = Object.values(world.orders).filter((o) => o.shopId === "s_sai" && o.status !== "CANCELLED" && istDay(o.createdAt) === istDay(NOW));
    const a = answer("How many orders today?", scope);
    expect(a.title).toBe("Orders today");
    expect(a.text).toMatch(new RegExp(`^Orders today: ${today.length} so far`));
    expect(a.basis).toBe("Counted from your shop's records. Nothing from other shops.");
  });

  it("marks forecasts and suggestions as such", () => {
    expect(answer("What should I make tomorrow?", scope).basis).toBe("A suggestion from your shop's orders. Nothing from other shops.");
    expect(answer("How many orders will come tomorrow?", scope).basis).toBe("A forecast from your shop's orders, not a promise. Nothing from other shops.");
  });

  it("charts sales by day over a week, and speaks a Telugu question's figure in Telugu", () => {
    expect(answer("How were sales last week?", scope).chart).toHaveLength(7);
    const te = answer("ఈ రోజు అమ్మకాలు ఎంత?", scope);
    expect(te.local).toMatch(/^ఈరోజు అమ్మకాలు: ₹[\d,.]+, \d+ ఆర్డర్లు$/);
    expect(te.telugu).toBe(te.local);
  });

  it("sends what it can't place on, with what it can always answer", () => {
    expect(answer("hello", scope)).toEqual({ intent: null, title: "", text: FALLBACK, basis: "Nothing from other shops", kind: "none" });
  });

  it("answers small talk on the phone, keeps numbers on the phone, and sends thinking to the server", () => {
    const hi = reply("hello", scope, { remote: true });
    expect(hi).toMatchObject({ by: "phone", chat: true, answer: { basis: "" } });
    expect(hi.by === "phone" && hi.answer.text).toMatch(/^Hello\./);
    expect(reply("How many orders today?", scope, { remote: true })).toMatchObject({ by: "phone", answer: { intent: "orders" } });
    expect(reply("Why did sales drop this week?", scope, { remote: true })).toMatchObject({ by: "server", fallback: { intent: "sales" } });
    expect(reply("What is a good name for a new combo?", scope, { remote: true })).toEqual({ by: "server", fallback: null });
    expect(reply("What is a good name for a new combo?", scope, { remote: false })).toMatchObject({ by: "phone", answer: { text: FALLBACK } });
    expect(reply("How do customers pay me online?", scope, { remote: true })).toMatchObject({ by: "phone", answer: { title: "Taking payments online", help: { person: false } } });
    expect(reply("someone is using my account", scope, { remote: true })).toMatchObject({ by: "phone", answer: { help: { person: true } } });
    expect(reply("my otp is 482913", scope, { remote: true })).toMatchObject({ by: "phone", chat: true, answer: { text: expect.stringMatching(/^Please don't share/) } });
    expect(welcome(scope, "en")).toMatch(/^Good morning\. I'm Mitra, your shop's assistant\. Sales today: /);
    expect(reply("and yesterday?", scope, { remote: true, last: { topic: "orders", answer: "Orders today: 4 so far." } })).toMatchObject({ by: "phone", answer: { intent: "orders", title: "Orders yesterday" } });
  });
});

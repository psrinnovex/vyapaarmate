import { istDay } from "@shared/sync/model";
import { seedWorld } from "@shared/sync/seed";
import { answer, FALLBACK, intentOf, SPOKEN, SUGGESTED } from "./ask";
import { pastDays } from "./engine";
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

describe("Ask", () => {
  it("matches questions with the website's keywords, in its order", () => {
    expect(SUGGESTED.map(intentOf)).toEqual(["tomorrow", "regulars", "price"]);
    expect(intentOf(SPOKEN.q)).toBe("tomorrow");
    expect(intentOf("ఈ వారం అమ్మకాలు ఎందుకు తగ్గాయి?")).toBe("sales");
    expect(intentOf("When is the rush?")).toBe("busy");
    expect(intentOf("What is popular?")).toBe("best");
    expect(intentOf("hello")).toBeNull();
  });

  const world = seedWorld(NOW);
  const scope = { world, shopId: "s_sai", now: NOW };
  const days = pastDays(scope);

  it("answers from the shop's own numbers and says what they rest on", () => {
    const tomorrow = answer("What should I make tomorrow?", scope, days);
    expect(tomorrow.text).toMatch(/^Tomorrow is a Wednesday\. My forecast is \d+ to \d+ orders, against \d+ to \d+ for today\./);
    expect(tomorrow.text).toMatch(/This is a range, not a promise/);
    expect(tomorrow.basis).toBe("A forecast from your shop's orders, not a promise. Nothing from other shops.");

    const sales = answer("How were sales this week?", scope, days);
    expect(sales.text).toMatch(/^From 24 Nov to 30 Nov sales were ₹[\d,]+ from \d+ orders\. I don't have the 7 days before to compare yet\./);
    expect(sales.chart).toHaveLength(7);
    expect(sales.telugu).toMatch(/^ఈ వారం అమ్మకాలు \d+ రూపాయలు/);
    const total = days.reduce((s, d) => s + d.orders, 0) + Object.values(world.orders).filter((o) => o.shopId === "s_sai" && o.status !== "CANCELLED" && istDay(o.createdAt) === istDay(NOW)).length;
    expect(sales.basis).toBe(`From ${total} orders in your shop. Nothing from other shops.`);

    expect(answer("Which regulars stopped coming?", scope, days).text).toMatch(/haven't ordered in over a week|Nobody to bring back/);
    expect(answer("When is the rush?", scope, days).text).toMatch(/^Your busiest stretch is /);
    expect(answer("Which item is popular?", scope, days).text).toMatch(/brings in the most money/);
    expect(answer("hello", scope, days)).toEqual({ intent: null, text: FALLBACK, basis: "Nothing from other shops" });
  });

  it("says so when there are no earlier days", () => {
    const fresh = { ...scope, since: NOW };
    expect(answer("What should I make tomorrow?", fresh, []).text).toBe("I need at least 3 earlier days of orders before I can forecast tomorrow. So far I have 0 days.");
    expect(answer("sales", fresh, []).text).toBe("I don't have any earlier days yet. Sales show here from tomorrow.");
    expect(addDays(istDay(NOW), 1)).toBe("2026-12-02");
  });
});

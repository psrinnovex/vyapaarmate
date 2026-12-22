import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { MONTHLY_PRICE, nextPrices, planPrice } from "./billing/plans";
import { COMPANY } from "./company";
import { APP_RELEASE, appRuleProblem, compareVersions, earliestPriceDay, istStart, noticeFor, noticeProblem, onPlatform, platformFacts, priceProblem, setPlatform } from "./platform";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 22, 6, 0); // 22 Dec 2026, 11:30 am in India
const now = { growth: 19_900, pro: 49_900 };

afterEach(() => setPlatform(null));

test("company details follow what the team set, and fall back when it is cleared", () => {
  const before = COMPANY.gstin;
  setPlatform({ company: { gstin: "37ABCDE1234F1Z5", phone: "9876543210" } });
  assert.equal(COMPANY.gstin, "37ABCDE1234F1Z5");
  assert.equal(COMPANY.phone, "9876543210");
  setPlatform({ company: {} });
  assert.equal(COMPANY.gstin, before);
});

test("a price change counts from its day, a year stays ten months and the Founding price stays locked", () => {
  const from = Date.now() + 31 * DAY;
  setPlatform({ prices: [{ from: Date.now() - DAY, growth: 24_900, pro: 59_900 }, { from, growth: 29_900, pro: 69_900 }] });
  assert.equal(MONTHLY_PRICE.growth, 24_900);
  assert.equal(planPrice("pro", "month"), 59_900);
  assert.equal(planPrice("pro", "year", { at: from }), 699_000);
  assert.equal(planPrice("pro", "month", { foundingLocked: true, at: from }), 29_900);
  assert.equal(nextPrices()?.growth, 29_900);
});

test("a rise needs 30 days' notice, a cut can start today", () => {
  const today = istStart(NOW);
  assert.equal(new Date(today).toISOString(), "2026-12-21T18:30:00.000Z");
  assert.equal(earliestPriceDay(now, { growth: 24_900, pro: 49_900 }, NOW), today + 30 * DAY);
  assert.equal(earliestPriceDay(now, { growth: 14_900, pro: 49_900 }, NOW), today);
  const problem = (growth: number, pro: number, from: number) => priceProblem(now, { growth, pro, from }, NOW, 29_900);
  assert.match(problem(24_900, 49_900, today + 29 * DAY)!, /30 days/);
  assert.equal(problem(24_900, 49_900, today + 30 * DAY), null);
  assert.equal(problem(14_900, 49_900, today), null);
  assert.match(problem(14_900, 49_900, today - DAY)!, /today or a later/);
  assert.match(problem(19_900, 49_900, today)!, /prices now/);
  assert.match(problem(19_950, 49_900, today)!, /whole rupees/);
  assert.match(problem(49_900, 49_900, today + 40 * DAY)!, /more than Growth/);
  assert.match(problem(19_900, 24_900, today)!, /Founding/);
  assert.match(problem(19_900, 99_900, today + 40 * DAY)!, /double/);
  assert.match(problem(14_900, 49_900, today + 400 * DAY)!, /within a year/);
});

test("the oldest version can't be newer than the newest app, and links are https", () => {
  assert.equal(compareVersions("1.0.10", "1.0.9"), 1);
  assert.equal(compareVersions("1.0", "1.0.0"), 0);
  assert.equal(compareVersions("2.0.0", "1.99.99"), 1);
  assert.equal(compareVersions("1", "1.0.1"), -1);
  assert.equal(appRuleProblem({ min: APP_RELEASE, link: null }), null);
  assert.match(appRuleProblem({ min: "9.0.0", link: null })!, /newest app/);
  assert.match(appRuleProblem({ min: "1.0", link: null })!, /three numbers/);
  assert.match(appRuleProblem({ min: "1.0.0", link: "http://example.com/app.apk" })!, /https/);
});

test("the newest app version here is the one in the app's config", () => {
  const config = readFileSync(new URL("../apps/mobile/app.config.ts", import.meta.url), "utf8");
  assert.ok(config.includes(`"${APP_RELEASE}"`), `apps/mobile/app.config.ts says ${APP_RELEASE}`);
});

test("a notice shows to its own app until it ends", () => {
  setPlatform({ notice: { id: "n1", text: "Payments are slow today", to: "business", until: NOW + DAY } });
  assert.equal(noticeFor("business", NOW)?.id, "n1");
  assert.equal(noticeFor("customer", NOW), null);
  assert.equal(noticeFor("business", NOW + DAY), null);
  assert.match(noticeProblem({ text: "Hi", until: NOW + DAY }, NOW)!, /Write/);
  assert.match(noticeProblem({ text: "Payments are slow", until: NOW }, NOW)!, /still to come/);
  assert.match(noticeProblem({ text: "Payments are slow", until: NOW + 61 * DAY }, NOW)!, /60 days/);
});

test("listeners hear a change once, and an answer without newer parts keeps their defaults", () => {
  let heard = 0;
  const stop = onPlatform(() => heard++);
  setPlatform({ company: { phone: "9876543210" } });
  setPlatform({ company: { phone: "9876543210" } });
  stop();
  setPlatform({});
  assert.equal(heard, 1);
  assert.equal(platformFacts().paused.orders, false);
});

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, test } from "node:test";
import { artPath, closedLine, festivalCode, festivalDate, festivalFor, festivalMessage, festivalProblem, festivalTitle, iconFor, iconPath, isReadyArt, plannedFrom, READY_ART, READY_FESTIVALS, soonFestivals, startsFor, toPlan, dayStart, type Festival } from "./festivals";
import { PLATFORM_DEFAULTS, setPlatform, type PlatformFacts } from "./platform";

const DAY = 86_400_000;
const ist = (text: string) => Date.parse(`${text}+05:30`);
const REF = "m_3f9a0c2b7d1e4a5f.1024x1024.f8fbf7";

const deepavali: Festival = { id: "fs_1", ...plannedFrom(READY_FESTIVALS.find((f) => f.art === "deepavali")!) };
const facts = (more: Partial<PlatformFacts>): PlatformFacts => ({ ...PLATFORM_DEFAULTS, ...more });

afterEach(() => setPlatform(null));

test("a festival starts and ends at midnight in India, for businesses earlier than for customers", () => {
  const now = facts({ festivals: [deepavali] });
  assert.equal(festivalFor("customer", ist("2027-10-21T23:59:59"), now), null);
  assert.equal(festivalFor("customer", ist("2027-10-22T00:00:00"), now)?.name, "Deepavali");
  assert.equal(festivalFor("customer", ist("2027-10-29T23:59:59"), now)?.name, "Deepavali");
  assert.equal(festivalFor("customer", ist("2027-10-30T00:00:00"), now), null);
  assert.equal(festivalFor("business", ist("2027-10-14T23:59:59"), now), null);
  assert.equal(festivalFor("business", ist("2027-10-15T00:00:00"), now)?.name, "Deepavali");
  // Customers may hear of it for a day more; for businesses it is over with the day.
  const longer = facts({ festivals: [{ ...deepavali, until: dayStart("2027-10-31") }] });
  assert.equal(festivalFor("customer", ist("2027-10-30T09:00:00"), longer)?.name, "Deepavali");
  assert.equal(festivalFor("business", ist("2027-10-30T09:00:00"), longer), null);
});

test("the icon is the festival's while it is on, else the everyday one, for each app on its own", () => {
  const list = [{ ...deepavali, icons: { customer: "deepavali", business: null } }];
  const during = ist("2027-10-25T12:00:00");
  assert.equal(iconFor("customer", during, facts({ festivals: list })), "deepavali");
  assert.equal(iconFor("business", during, facts({ festivals: list, icons: { customer: null, business: REF } })), REF);
  assert.equal(iconFor("business", during, facts({ festivals: list })), null);
  // Businesses are told from 15 October; the icon still waits for the 22nd.
  assert.equal(iconFor("customer", ist("2027-10-16T12:00:00"), facts({ festivals: list, icons: { customer: REF, business: null } })), REF);
});

test("of two festivals at once, the next to come shows, and a passed one gives way", () => {
  const rajyotsava: Festival = { ...deepavali, id: "fs_2", name: "Kannada Rajyotsava", day: dayStart("2027-11-01"), from: dayStart("2027-10-25"), until: dayStart("2027-11-02"), icons: { customer: "rajyotsava", business: null } };
  const now = facts({ festivals: [rajyotsava, { ...deepavali, until: dayStart("2027-10-31") }] });
  assert.equal(festivalFor("customer", ist("2027-10-28T10:00:00"), now)?.name, "Deepavali");
  assert.equal(iconFor("customer", ist("2027-10-28T10:00:00"), now), "deepavali");
  assert.equal(festivalFor("customer", ist("2027-10-30T10:00:00"), now)?.name, "Kannada Rajyotsava");
});

test("an older answer without icons or festivals changes nothing, and pages are told only what is near", () => {
  setPlatform({ company: {} });
  assert.equal(iconFor("customer", Date.now()), null);
  assert.equal(festivalFor("business", Date.now()), null);
  const at = ist("2027-09-20T10:00:00");
  assert.deepEqual(soonFestivals([deepavali], at).length, 1);
  assert.deepEqual(soonFestivals([deepavali], at - 30 * DAY).length, 0);
  assert.deepEqual(soonFestivals([deepavali], deepavali.until).length, 0);
});

test("an icon's address: our own, ready-made or uploaded, and the website has every ready-made file", () => {
  assert.equal(iconPath("customer", null), "/icons/icon-192.png");
  assert.equal(iconPath("customer", null, "mask"), "/icons/icon-maskable-512.png");
  assert.equal(iconPath("business", null, 512), "/icons/icon-business-192.png");
  assert.equal(iconPath("business", REF, 512), `/api/v2/icon/${REF}/512.png`);
  assert.equal(iconPath("customer", "../secret"), "/icons/icon-192.png");
  for (const app of ["customer", "business"] as const) {
    assert.ok(existsSync(`public${iconPath(app, null)}`));
    for (const key of READY_ART) assert.ok(existsSync(`public${iconPath(app, key)}`), iconPath(app, key));
  }
  for (const key of READY_ART) assert.ok(existsSync(`public${artPath(key)}`), artPath(key));
});

test("a card says today and tomorrow, and the words to start from fit what offers and campaigns take", () => {
  assert.equal(festivalTitle(deepavali, ist("2027-10-25T09:00:00")), "Deepavali, Friday 29 October");
  assert.equal(festivalTitle(deepavali, ist("2027-10-28T23:00:00")), "Deepavali, tomorrow");
  assert.equal(festivalTitle(deepavali, ist("2027-10-29T00:30:00")), "Deepavali, today");
  assert.equal(festivalCode(deepavali), "DEEPAVALI");
  assert.equal(festivalCode({ name: "Eid", day: deepavali.day }), "EID29");
  assert.equal(festivalCode({ name: "దీపావళి", day: deepavali.day }), "FEST29");
  for (const ready of READY_FESTIVALS) assert.match(festivalCode(plannedFrom(ready)), /^[A-Z0-9]{4,12}$/);
  assert.equal(festivalMessage(deepavali), "Deepavali is on Friday 29 October. Order early, so your order is ready in time.");
  assert.equal(festivalDate(deepavali.day), "2027-10-29");
  assert.equal(closedLine([], false), "");
  assert.equal(closedLine(["A"], true), "A is closed today");
  assert.equal(closedLine(["A", "B"], false), "A and B are closed that day");
  assert.equal(closedLine(["A", "B", "C", "D"], false), "A, B and 2 more are closed that day");
});

test("a theme an app has shipped with is never taken away", () => {
  // A phone showing that icon would lose the app from its home screen with the update
  // (apps/mobile/plugins/with-app-icons.js). Add themes at the end; keep these.
  const shipped =
    "new-year bhogi sankranti pongal republic-day valentines shivaratri womens-day ramzan holi easter ugadi vaisakhi tamil-new-year vishu rama-navami mahavir-jayanti akshaya-tritiya mothers-day bakrid buddha-purnima fathers-day friendship-day varalakshmi independence-day milad raksha-bandhan janmashtami teachers-day ganesh onam bathukamma navaratri dasara karwa-chauth dhanteras deepavali halloween rajyotsava chhath childrens-day guru-nanak christmas celebration gift";
  for (const key of shipped.split(" ")) assert.ok(isReadyArt(key), key);
});

test("every ready festival has its own icon and can be planned as it is, in the order of the year", () => {
  const now = ist("2026-12-24T10:00:00");
  let last = 0;
  for (const ready of READY_FESTIVALS) {
    const plan = plannedFrom(ready);
    assert.equal(festivalProblem(plan, now), null, ready.art);
    assert.deepEqual(plan.icons, { customer: ready.art, business: ready.art });
    assert.ok(plan.day >= last, `${ready.art} is in order`);
    assert.ok(startsFor({ id: "x", ...plan }, "business") <= plan.from, `${ready.art}: businesses hear first`);
    for (const text of [plan.customers!.text, plan.businesses!.text]) {
      assert.doesNotMatch(text, /[!]|\p{Extended_Pictographic}/u);
      assert.equal(text.endsWith("."), text.includes(". "), text);
    }
    last = plan.day;
  }
  assert.equal(new Set(READY_FESTIVALS.map((f) => f.art)).size, READY_FESTIVALS.length);
  const free = READY_ART.filter((key) => !READY_FESTIVALS.some((f) => f.art === key));
  assert.deepEqual(free, ["celebration", "gift"], "themes for the team's own occasions");
});

test("what can't be saved says why", () => {
  const now = ist("2027-10-01T10:00:00");
  const plan = plannedFrom(READY_FESTIVALS.find((f) => f.art === "deepavali")!);
  assert.equal(festivalProblem(plan, now), null);
  assert.match(festivalProblem({ ...plan, name: " " }, now)!, /name/);
  assert.match(festivalProblem({ ...plan, from: plan.day + DAY, until: plan.day + 2 * DAY }, now)!, /starts/);
  assert.match(festivalProblem({ ...plan, until: plan.day }, now)!, /ends/);
  assert.match(festivalProblem({ ...plan, from: plan.day - 40 * DAY }, now)!, /30 days/);
  assert.match(festivalProblem({ ...plan, day: plan.day + 3600 }, now)!, /days again/);
  assert.match(festivalProblem(plan, plan.until)!, /passed/);
  assert.match(festivalProblem({ ...plan, prepare: 30 }, now)!, /21/);
  assert.match(festivalProblem({ ...plan, icons: { customer: "nope", business: null } }, now)!, /icon again/);
  assert.match(festivalProblem({ ...plan, customers: { text: "Hi", kind: null } }, now)!, /customers/);
  assert.match(festivalProblem({ ...plan, businesses: { text: "x".repeat(161) } }, now)!, /businesses/);
  assert.match(festivalProblem({ ...plan, icons: { customer: null, business: null }, customers: null, businesses: null }, now)!, /icon, or tell/);
  assert.equal(festivalProblem({ ...plan, icons: { customer: REF, business: null }, customers: null, businesses: null }, now), null);
});

test("the ready calendar leaves out what has passed and what is planned", () => {
  const now = ist("2027-10-20T10:00:00");
  const left = (list: Pick<Festival, "art" | "day">[]) => toPlan(list, now).map((f) => f.art);
  assert.deepEqual(left([]).slice(0, 3), ["dhanteras", "deepavali", "halloween"]);
  assert.equal(left([{ art: "deepavali", day: deepavali.day + DAY }]).includes("deepavali"), false);
  assert.equal(left([{ art: "deepavali", day: deepavali.day - 365 * DAY }]).includes("deepavali"), true);
});

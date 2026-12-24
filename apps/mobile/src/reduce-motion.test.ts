import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * With animations turned off on an Android phone, Reanimated ends a `layout` transition at once without moving the
 * view: it stays at its old place, over whatever took that place. So every `layout` is left out when motion is reduced.
 */
const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter((name) => /\.tsx$/.test(name) && !name.includes(".test."));
const transitions = files.flatMap((name) => [...readFileSync(join(__dirname, name), "utf8").matchAll(/<Animated\.\w+[^<]*?\slayout=\{([^}]*)\}/g)].map(([, value]) => [name, value.trim()]));

it("finds the transitions", () => {
  expect(transitions.length).toBeGreaterThan(8);
});

it.each(transitions)("%s moves its views with animations off: %s", (_, value) => {
  expect(value).toMatch(/^reduce \? undefined : /);
});

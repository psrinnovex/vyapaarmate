import { test } from "node:test";
import assert from "node:assert/strict";
import { foodProblem, guessFood } from "./food-mark";

const cases: [string, ReturnType<typeof guessFood>][] = [
  ["Chicken biryani", "NON_VEG"],
  ["CHICKEN TIKKA", "NON_VEG"],
  ["Butter chicken", "NON_VEG"],
  ["Chicken 65", "NON_VEG"],
  ["Mutton curry", "NON_VEG"],
  ["Fish fry", "NON_VEG"],
  ["Prawns masala", "NON_VEG"],
  ["Apollo fish", "NON_VEG"],
  ["Kodi pulao", "NON_VEG"],
  ["Mushroom chicken", "NON_VEG"],
  ["Chicken veg noodles", "NON_VEG"],
  ["Chicken and egg roll", "NON_VEG"],
  ["Non-veg thali", "NON_VEG"],
  ["Non veg meals", "NON_VEG"],
  ["Nonveg combo", "NON_VEG"],
  ["Haleem", "NON_VEG"],
  ["Shawarma", "NON_VEG"],
  ["Egg fried rice", "EGG"],
  ["Egg puff", "EGG"],
  ["Eggs benedict", "EGG"],
  ["Anda bhurji", "EGG"],
  ["Masala omelette", "EGG"],
  ["Veg omelette", "EGG"],
  ["Veg biryani", "VEG"],
  ["Veg haleem", "VEG"],
  ["Paneer shawarma", "VEG"],
  ["Veg puff", "VEG"],
  ["Paneer bhurji", "VEG"],
  ["Masala dosa", "VEG"],
  ["Idli (2)", "VEG"],
  ["Paneer butter masala", "VEG"],
  ["Drumstick sambar", "VEG"],
  ["Filter coffee", "VEG"],
  ["Gobi manchurian", "VEG"],
  ["Eggless chocolate cake", "VEG"],
  ["Eggless omelette", "VEG"],
  ["Veg thali", "VEG"],
  ["Chocolate cake", null],
  ["Biryani", null],
  ["Haircut", null],
  ["", null]
];

test("the mark an item's name points to", () => {
  for (const [name, food] of cases) assert.equal(guessFood(name), food, name);
});

test("a food shop's item needs a mark before it is saved", () => {
  assert.equal(foodProblem(true, null), "Choose veg, egg or non-veg");
  assert.equal(foodProblem(true, "EGG"), null);
  assert.equal(foodProblem(false, null), null);
});

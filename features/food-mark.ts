import type { FoodType } from "./sync/model";

/**
 * The veg, egg or non-veg mark an item's name points to, so the owner of a food shop starts from
 * the right mark and only checks it. FSSAI counts egg as non-veg: egg items carry the non-veg
 * triangle, and the mark stays EGG so customers can still tell them apart.
 *
 * A guess, never the final word: the owner sees it, can change it, and an item is saved only once
 * it has a mark. Names that say nothing about meat or egg (a cake, a pizza, a biryani) get none.
 */

/** Animals and meats: the item is non-veg even when the name also says veg ("Chicken veg noodles"). */
const MEAT = new Set([
  "chicken", "chiken", "chikken", "murgh", "murg", "kodi", "kozhi", "koli", "natukodi",
  "mutton", "gosht", "ghosht", "lamb", "goat", "keema", "kheema", "kima", "beef", "pork", "bacon", "ham",
  "salami", "sausage", "pepperoni", "meat", "meatball", "turkey", "duck", "quail", "rabbit", "kamju",
  "fish", "machli", "machhi", "machi", "meen", "chepa", "chepala", "maach", "prawn", "shrimp", "jhinga", "jheenga",
  "royyalu", "crab", "kekda", "peetha", "lobster", "squid", "calamari", "mussel", "oyster", "clam", "tuna", "salmon",
  "pomfret", "surmai", "rohu", "hilsa", "ilish", "bangda", "mackerel", "sardine", "anchovy", "basa", "tilapia",
  "seafood", "kaleji", "liver", "bheja", "tangdi", "wings", "nalli", "boti", "talakaya"
]);

/** Dishes that are meat unless the name says otherwise ("Veg haleem", "Paneer shawarma"). */
const USUALLY_MEAT = new Set(["haleem", "nihari", "paya", "shawarma", "seekh", "galouti", "kakori", "rogan", "vindaloo"]);

const EGG = new Set(["egg", "anda", "ande", "omelette", "omelet", "omlet", "amlet", "kodiguddu", "guddu", "muttai", "mutta", "motte"]);

/** Words that say the item is meant to be veg; "eggless" also takes egg away. */
const SAYS_VEG = new Set(["veg", "vegetable", "veggie", "vegetarian", "vegan", "eggless", "paneer", "panner", "soya", "tofu", "mushroom", "jackfruit"]);

/** Dishes that are veg when nothing in the name says meat or egg. */
const USUALLY_VEG = new Set([
  "dal", "daal", "dhal", "pappu", "aloo", "alu", "gobi", "gobhi", "chana", "chole", "rajma", "palak", "bhindi", "baingan",
  "bendakaya", "vankaya", "dosakaya", "gongura", "corn", "idli", "idly", "dosa", "dosai", "vada", "vadai", "wada",
  "upma", "pongal", "poha", "uttapam", "pesarattu", "sambar", "sambhar", "rasam", "curd", "perugu", "dahi", "lassi",
  "buttermilk", "chaas", "majjiga", "raita", "tea", "chai", "coffee", "juice", "milk", "milkshake", "kulfi",
  "payasam", "kheer", "halwa", "jamun", "jalebi", "laddu", "ladoo", "barfi", "burfi", "rasgulla", "rasmalai", "mysorepak",
  "samosa", "kachori", "pakoda", "pakora", "bajji", "bonda", "punugulu", "dhokla", "bhaji", "roti", "chapati",
  "chapathi", "phulka", "naan", "kulcha", "paratha", "parotta", "puri", "poori", "bhatura", "rice", "annam", "pulao",
  "khichdi", "bisibele", "chutney", "pachadi", "avakaya", "salad", "fruit", "lemon", "lime", "nimbu", "soda",
  "mocktail", "mojito", "manchurian", "thali", "meals", "sabzi", "sabji"
]);

/** The words of a name, lower case, without plural endings ("Prawns" is prawn). */
function words(name: string): string[] {
  return String(name ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const known = (word: string, set: Set<string>) =>
  set.has(word) || (word.endsWith("s") && set.has(word.slice(0, -1))) || (word.endsWith("es") && set.has(word.slice(0, -2)));

export function guessFood(name: string): FoodType | null {
  const list = words(name);
  let meat = false;
  let usuallyMeat = false;
  let egg = false;
  let saysVeg = false;
  let usuallyVeg = false;
  for (let i = 0; i < list.length; i++) {
    const word = list[i];
    // "Non-veg", "non veg" and "nonveg" say non-veg; the "veg" after "non" is not a veg word.
    if (word === "nonveg" || (word === "non" && (list[i + 1] === "veg" || list[i + 1] === "vegetarian"))) {
      meat = true;
      if (word === "non") i++;
      continue;
    }
    if (known(word, MEAT)) meat = true;
    else if (known(word, USUALLY_MEAT)) usuallyMeat = true;
    else if (known(word, EGG)) egg = true;
    else if (known(word, SAYS_VEG)) saysVeg = true;
    else if (known(word, USUALLY_VEG)) usuallyVeg = true;
  }
  if (list.includes("eggless")) egg = false;
  if (meat) return "NON_VEG";
  if (egg) return "EGG";
  if (saysVeg) return "VEG";
  if (usuallyMeat) return "NON_VEG";
  if (usuallyVeg) return "VEG";
  return null;
}

export const FOOD_LABEL: Record<FoodType, string> = { VEG: "Veg", EGG: "Egg", NON_VEG: "Non-veg" };

/** What an item still needs before it is saved in a food shop, or null. */
export const foodProblem = (isFoodShop: boolean, food: FoodType | null | undefined) => (isFoodShop && !food ? "Choose veg, egg or non-veg" : null);

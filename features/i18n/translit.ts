/**
 * Writes a shop's English name in its signboard script (Telugu, Kannada or Hindi), on the device,
 * with no service and no cost: "Sri Sai Tiffins" becomes "శ్రీ సాయి టిఫిన్స్".
 *
 * English spelling is read the way Indian shop names are said (sh, ch, th, dh, aa, ee, oo...). Words
 * shop names use often (Sri, Tiffins, Bakery, Stores...) have fixed spellings, because English
 * spelling alone can't tell how they sound. The result is a starting point the owner can still fix.
 *
 * How it works: the name becomes a sound spelling (k, kh, T for ట, D for డ, N for ణ, Sh for ష,
 * aa, ii, uu, R for ృ...), and that is drawn in Devanagari. Telugu and Kannada letters sit at the
 * same places in their Unicode blocks as the Devanagari ones, so the same letters shift across.
 */

export type SignScript = "te" | "kn" | "hi";

/** Common shop-name words, as they are said. Keys are lower case. */
const WORDS: Record<string, string> = {
  sri: "shrii", shri: "shrii", sree: "shrii", shree: "shrii", sai: "saayi", om: "om",
  tiffin: "Tiphin", tiffins: "Tiphins", centre: "sEnTar", center: "sEnTar", bakery: "bekarii", bakers: "bekars", cakes: "keks", cake: "kek",
  sweets: "sviiTs", sweet: "sviiT", stores: "sTors", store: "sTor", general: "jEnaral", kirana: "kiraaNaa", provisions: "proviZans",
  salon: "sEluun", saloon: "sEluun", clinic: "klinik", clinics: "kliniks", kitchen: "kichan", cafe: "kaphe", hotel: "hoTal", mess: "mEs",
  restaurant: "rEsTaaranT", juice: "juus", tea: "Tii", coffee: "kaaphii", beauty: "byuuTii", parlour: "paarlar", parlor: "paarlar",
  medical: "mEDikal", medicals: "mEDikals", pharmacy: "phaarmasii", mart: "maarT", super: "suupar", supermarket: "suuparmaarkEt",
  market: "maarkEt", foods: "phuuDs", food: "phuuD", family: "phyaamilii", new: "nyuu", point: "paayinT", corner: "kaarnar",
  fresh: "phrEsh", fruits: "phruuTs", vegetables: "vEjiTabuls", chicken: "chikan", mutton: "maTan", fish: "phish", dosa: "dosa",
  idli: "iDlii", chai: "chaay", tiffinz: "Tiphins", lakshmi: "lakShmii", laxmi: "lakShmii", mahalakshmi: "mahaalakShmii", shanti: "shaanti", santosh: "santoSh", ganesh: "gaNesh", ganesha: "gaNesha",
  venkateswara: "vEnkaTeshvara", venkata: "vEnkaTa", venkat: "vEnkaT", venkatesh: "vEnkaTeSh", durga: "durgaa", krishna: "kRShNa", balaji: "baalaajii", annapurna: "annapuurNa",
  rama: "raama", ram: "raam", raju: "raaju", reddy: "rEDDi", rao: "raav", glow: "glo", srinivasa: "shriinivaasa", padma: "padma",
  hair: "hEyir", studio: "sTuDiyo", dental: "DEnTal", care: "ker", health: "hElt", and: "anD", sons: "sans", brothers: "braadars",
  enterprises: "EnTarpraijas", traders: "TreDars", bhavan: "bhavan", bhavani: "bhavaanii", vilas: "vilaas", nilayam: "nilayam",
  dr: "Daa", pvt: "praiveT", ltd: "limiTED",
  // Menu and service words, so an item's name comes out the way the counter says it
  masala: "masaalaa", filter: "philTar", biryani: "biryaanii", pulao: "pulaav", butter: "baTar", roti: "roTii", chapati: "chapaatii", chapathi: "chapaatii",
  parotta: "paroTaa", parota: "paroTaa", paratha: "paraaTaa", poori: "puurii", puri: "puurii", upma: "upmaa", pongal: "pOngal", vada: "vaDa", wada: "vaDa",
  sambar: "saambaar", sambhar: "saambaar", curd: "karD", rice: "rais", curry: "karrii", fried: "phraiD", fry: "phrai", noodles: "nuuDuls",
  manchurian: "manchuuriyan", gobi: "gobii", veg: "vEj", egg: "Eg", eggs: "Egs", meals: "miils", meal: "miil", thali: "thaalii", lassi: "lassii",
  shake: "Shek", cream: "kriim", ice: "ais", chocolate: "chaaklET", vanilla: "vEnillaa", bread: "brED", bun: "ban", puff: "paph", biscuit: "biskET",
  biscuits: "biskETs", samosa: "samosaa", pakoda: "pakoDaa", pakora: "pakoDaa", bajji: "bajjii", halwa: "halvaa", gulab: "gulaab", jamun: "jaamuun",
  laddu: "laDDu", ladoo: "laDDu", mysore: "maisuur", pak: "paak", roast: "rosT", onion: "aaniyan", plain: "plEyin", special: "spEshal", combo: "kaambo",
  mini: "minii", full: "phul", half: "haaph", plate: "pleT", water: "vaaTar", bottle: "baaTil", soda: "soDaa", lemon: "lEman", lime: "laim",
  mango: "myaango", orange: "aarEnj", apple: "yaapil", banana: "banaanaa", tomato: "TOmaaTo", soup: "suup", sandwich: "saanDvich", burger: "bargar",
  pizza: "pijjaa", fries: "phrais", french: "phrEnch", chilli: "chillii", chili: "chillii", garlic: "gaarlik", ginger: "jinjar", pepper: "pEpar",
  kulcha: "kulchaa", dal: "daal", dhal: "daal", tadka: "taDkaa", jeera: "jiiraa", kaju: "kaaju", tikka: "Tikkaa", kebab: "kabaab", kabab: "kabaab",
  tandoori: "tanduurii", shawarma: "shavarmaa", badam: "baadaam", idly: "iDlii", drink: "Drink", drinks: "Drinks", snack: "snaak", snacks: "snaaks",
  starter: "sTaarTar", starters: "sTaarTars", haircut: "hEyirkaT", cut: "kaT", shave: "Shev", facial: "pheShiyal", pack: "pyaak", uttapam: "uttappam", massage: "masaaj", spa: "spaa",
  colour: "kalar", color: "kalar", wash: "vaaSh", consultation: "kansalTeshan", checkup: "chEkap", test: "TEsT"
};

/**
 * Initials (PSHR, KFC, S.V.) are read out letter by letter, as signboards write them. Telugu and
 * Kannada write the short e of F, H, L, M, N, S, X and Z, and keep a closing consonant's virama.
 */
const LETTERS: Record<string, string> = {
  a: "ए", b: "बी", c: "सी", d: "डी", e: "ई", f: "ऎफ्", g: "जी", h: "हॆच्", i: "ऐ", j: "जे", k: "के", l: "ऎल्", m: "ऎं",
  n: "ऎन्", o: "ओ", p: "पी", q: "क्यू", r: "आर्", s: "ऎस्", t: "टी", u: "यू", v: "वी", w: "डब्ल्यू", x: "ऎक्स्", y: "वै", z: "जॆड्"
};
const LETTERS_HI: Record<string, string> = {
  a: "ए", b: "बी", c: "सी", d: "डी", e: "ई", f: "एफ़", g: "जी", h: "एच", i: "आई", j: "जे", k: "के", l: "एल", m: "एम",
  n: "एन", o: "ओ", p: "पी", q: "क्यू", r: "आर", s: "एस", t: "टी", u: "यू", v: "वी", w: "डब्ल्यू", x: "एक्स", y: "वाई", z: "ज़ेड"
};
/** Zero-width non-joiner: keeps ఎస్ and హెచ్ apart instead of joining them into one letter. */
const ZWNJ = "\u200c";

/** Initials in Devanagari: each letter's name, kept apart where a virama meets a consonant. */
function spell(word: string, script: SignScript): string {
  const names = script === "hi" ? LETTERS_HI : LETTERS;
  let out = "";
  for (const ch of word.toLowerCase()) {
    const name = names[ch] ?? "";
    if (out.endsWith(VIRAMA) && /^[\u0915-\u0939]/.test(name)) out += ZWNJ;
    out += name;
  }
  return out;
}

/** Whether a word is initials: one letter, no vowel at all, or up to three capitals in a mixed-case name. */
function initials(word: string, mixedCase: boolean): boolean {
  if (word.length === 1 || !/[aeiouy]/i.test(word)) return !(word.toLowerCase() in WORDS);
  return mixedCase && word.length <= 3 && word === word.toUpperCase() && !(word.toLowerCase() in WORDS);
}

/** Sounds, longest first. Each maps to a Devanagari consonant, or a vowel (letter, sign). */
const CONS: Record<string, string> = {
  kSh: "क्ष", kh: "ख", k: "क", gh: "घ", g: "ग", chh: "छ", ch: "च", jh: "झ", j: "ज", Th: "ठ", T: "ट", Dh: "ढ", D: "ड", N: "ण",
  th: "थ", t: "त", dh: "ध", d: "द", n: "न", ph: "फ", p: "प", bh: "भ", b: "ब", m: "म", y: "य", r: "र", l: "ल", L: "ळ", v: "व",
  Sh: "ष", sh: "श", s: "स", h: "ह", Z: "ज़"
};
const VOWELS: Record<string, [string, string]> = {
  aa: ["आ", "ा"], ai: ["ऐ", "ै"], au: ["औ", "ौ"], ii: ["ई", "ी"], uu: ["ऊ", "ू"], R: ["ऋ", "ृ"],
  a: ["अ", ""], i: ["इ", "ि"], u: ["उ", "ु"], e: ["ए", "े"], o: ["ओ", "ो"],
  // Short e and o, written only in Telugu and Kannada (Hindi uses e and o).
  E: ["ऎ", "ॆ"], O: ["ऒ", "ॊ"]
};
/** Words Hindi spells its own way. */
const WORDS_HI: Record<string, string> = { sai: "saaii", general: "janaral", dosa: "Dosaa", vada: "vaDaa", wada: "vaDaa", shake: "shek", facial: "pheshiyal", pack: "paik", hair: "heyar", haircut: "heyarkaT" };
const TOKENS = [...Object.keys(CONS), ...Object.keys(VOWELS)].sort((a, b) => b.length - a.length);
const VIRAMA = "्";
/** Consonants a nasal before them is written as the nasal dot (ం, ಂ, ं): "venkat", "centre". */
const STOPS = new Set(["kSh", "kh", "k", "gh", "g", "chh", "ch", "jh", "j", "Th", "T", "Dh", "D", "th", "t", "dh", "d", "ph", "p", "bh", "b"]);
const ANUSVARA = "ं";

/** An English word as it is said, in the sound spelling above. */
function sounds(word: string, script: SignScript): string {
  const known = (script === "hi" ? WORDS_HI[word] : undefined) ?? WORDS[word];
  if (known) return script === "hi" ? known.replace(/E/g, "e").replace(/O/g, "o") : known.replace(/sh$/, "Sh");
  let w = word
    .replace(/ph/g, "f")
    .replace(/(ff|ss|tt|rr|dd|gg|bb|zz|cc)/g, (m) => m[0])
    .replace(/ck/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/q/g, "k")
    // "ex" is a short e in Telugu and Kannada: ఇన్నోవెక్స్, ఎక్స్‌ప్రెస్
    .replace(/ex/g, script === "hi" ? "eks" : "Eks")
    .replace(/x/g, "ks")
    .replace(/w/g, "v")
    .replace(/z/g, "Z");
  if (w.length > 3 && /[^aeiou]e$/.test(w)) w = w.slice(0, -1); // a silent final e: "store", "cake"
  return w
    .replace(/ee/g, "ii")
    .replace(/oo/g, "uu")
    .replace(/ou/g, "au")
    .replace(/ay/g, "ai")
    .replace(/y$/, "ii")
    .replace(/([^aeiou])y(?=[^aeiou]|$)/g, "$1i")
    .replace(/f/g, "ph")
    .replace(/c/g, "k")
    .replace(/ksh/g, "kSh")
    // "th" in Indian names is the soft t (త: Sampath, Geetha); a plain t is the hard one (ట).
    .replace(/th/g, "\u03b8")
    .replace(/(^|[^n])t(?!h)/g, "$1T")
    .replace(/\u03b8/g, "t")
    // Telugu and Kannada names write a closing "sh" as ష, ಷ (రమేష్); Hindi as श (रमेश).
    .replace(/sh$/, script === "hi" ? "sh" : "Sh");
}

/** A sound spelling drawn in Devanagari; `final` keeps the virama on a closing consonant (te, kn). */
function draw(spelt: string, final: boolean): string {
  let out = "";
  let prevCons = false;
  let i = 0;
  while (i < spelt.length) {
    const tok = TOKENS.find((t) => spelt.startsWith(t, i));
    if (!tok) {
      i++;
      continue;
    }
    i += tok.length;
    if (tok in VOWELS) {
      const [letter, sign] = VOWELS[tok];
      out += prevCons ? sign : letter;
      prevCons = false;
      continue;
    }
    // n or m before another consonant: the nasal dot, the way signboards write it.
    const next = TOKENS.find((t) => spelt.startsWith(t, i));
    if ((tok === "n" || tok === "m") && next && STOPS.has(next)) {
      if (prevCons) prevCons = false;
      out += ANUSVARA;
      continue;
    }
    if (prevCons) out += VIRAMA;
    out += CONS[tok];
    prevCons = true;
  }
  if (prevCons && final) out += VIRAMA;
  return out;
}

const SHIFT: Record<SignScript, number> = { hi: 0, te: 0x0c00 - 0x0900, kn: 0x0c80 - 0x0900 };

function shift(text: string, script: SignScript) {
  if (script === "hi") return text;
  return Array.from(text)
    .map((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      if (ch === "़") return ""; // the nukta in ज़: Telugu and Kannada write plain జ, ಜ
      return c >= 0x0900 && c <= 0x097f ? String.fromCodePoint(c + SHIFT[script]) : ch;
    })
    .join("");
}

/** The name in the signboard script; digits, punctuation and unknown signs stay as they are. */
export function transliterate(name: string, script: SignScript): string {
  const mixedCase = /[a-z]/.test(name) && /[A-Z]/.test(name);
  return name
    .split(/(\s+|[^A-Za-z\s]+)/)
    .map((part) => {
      if (!/^[A-Za-z]+$/.test(part)) return part;
      if (initials(part, mixedCase)) return shift(spell(part, script), script);
      const word = part.toLowerCase();
      return shift(draw(sounds(word, script), script !== "hi"), script);
    })
    .join("")
    .trim();
}

/** Whether a saved name in the signboard script was fixed by hand, rather than written from the English name. */
export const fixedByHand = (saved: string, name: string, script: SignScript) => saved.trim() !== "" && saved.trim() !== transliterate(name, script);

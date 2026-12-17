/**
 * What a question to Mitra is about and for when, in English, Telugu, Hindi, and Telugu or Hindi
 * typed in English letters. Rules, not a model: the same question always means the same thing,
 * and understand.test.ts measures them against the labeled questions in examples.ts. A question
 * these rules don't place (topic null) goes to the language model with the shop's facts.
 *
 * A letter-pattern classifier trained on examples.ts was tried as a second layer and measured
 * by leave-one-out: right only 61 to 85 percent of the time it answered, so it would have turned
 * safe "not understood" into confident wrong numbers. It is not used.
 */

export type Topic =
  | "sales"
  | "orders"
  | "average"
  | "forecast"
  | "prep"
  | "stock"
  | "busy"
  | "best"
  | "worst"
  | "regulars"
  | "customers"
  | "price"
  | "unpaid"
  | "payments"
  | "waiting"
  | "cancelled"
  | "ratings"
  | "offers"
  | "bookings"
  | "grow";

export type Period = "today" | "yesterday" | "tomorrow" | "week" | "lastWeek" | "last7" | "month" | "lastMonth";

export interface Understood {
  topic: Topic | null;
  period: Period | null;
  /** The question's script: Telugu, Hindi (Devanagari), another Indian script, or English letters. */
  script: "latin" | "te" | "hi" | "other";
}

const any = (...res: RegExp[]) => (t: string) => res.some((re) => re.test(t));

// ---------- when ----------

const LAST_MONTH = any(/\b(last|previous|past) month\b/, /గత నెల|పోయిన నెల|\b(poyina|gatha|gata) nela\b/, /पिछले महीने|पिछला महीना|\bpich(h)?(le|la) mahin(e|a)\b/);
const MONTH = any(/\b(this month|month|monthly)\b/, /ఈ నెల|నెల/, /\b(ee )?nela\b/, /इस महीने|महीने|महीना/, /\b(is )?mahin(e|a)\b/);
const LAST_7 = any(/\b(last|past|previous) (7|seven) days\b/, /గత 7 రోజు|గత ఏడు రోజు/, /पिछले (7|सात) दिन/);
const LAST_WEEK = any(/\b(last|previous) week\b/, /గత వారం|పోయిన వారం|\b(poyina|gatha|gata) vaaram\b/, /पिछले (हफ्ते|सप्ताह)|पिछला हफ्ता|\bpich(h)?le hafte\b/);
const WEEK = any(/\b(this week|next week|week|weekly)\b/, /వారం/, /\b(ee )?vaaram\b/, /हफ्ते|हफ्ता|सप्ताह/, /\b(is )?haft(e|a)\b/);
const YESTERDAY = any(/\b(yesterday|last night)\b/, /నిన్న/, /\bninna\b/);
const TOMORROW = any(/\b(tomorrow|tmrw|tmr|tommorow|tomorow|tommorrow)\b/, /రేపు/, /\brepu\b/);
const TODAY = any(/\b(today|todays|tonight|this morning|so far)\b/, /ఈరోజు|ఈ రోజు|ఇవాళ|ఇవ్వాళ|నేడు/, /\b(ivala|ivvala|ivaala|eroju|eeroju|ee roju)\b/, /आज/, /\b(aaj|aj)\b/);
/** Hindi "kal" is both yesterday and tomorrow: the verb decides. */
const KAL = any(/कल/, /\bkal\b/);
const FUTURE_VERB = any(/ेंगे|ेगा|ेगी|एंगे|एगा|एगी|ऊं|ऊँ|बनाना|होगा|होगी/, /\b\w*(enge|unga|ungi)\b/, /\b(hoga|hogi|banau|banaun|banaoon|banana|aayenge|ayenge)\b/);
const PAST_VERB = any(/हुई|हुआ|आए|आये|था|थी|थे|बेचा|बिका|बिकी/, /\b(hui|hua|huyi|aaye|aye|tha|thi|the|becha|bika|biki|kamaya)\b/);

function periodOf(t: string, topic: Topic | null): Period | null {
  if (LAST_MONTH(t)) return "lastMonth";
  if (LAST_7(t)) return "last7";
  if (LAST_WEEK(t)) return "lastWeek";
  if (YESTERDAY(t)) return "yesterday";
  if (TOMORROW(t)) return "tomorrow";
  if (TODAY(t)) return "today";
  if (KAL(t)) {
    if (FUTURE_VERB(t)) return "tomorrow";
    if (PAST_VERB(t)) return "yesterday";
    return topic === "prep" || topic === "forecast" || topic === "bookings" ? "tomorrow" : "yesterday";
  }
  if (MONTH(t)) return "month";
  if (WEEK(t)) return "week";
  return null;
}

// ---------- what ----------

/** Questions about the app itself (plans, settings, how to do something): the model answers them from VyapaarMate's help. */
const ABOUT_APP = any(
  /\b(how do i|how can i|how to|how do customers|how do people|vyapaarmate|subscription|plans?|install|password|log ?in|settings?)\b/,
  // General advice the grow plan doesn't place ("tips for my staff"): the model answers it.
  /\b(tips?|ideas?|advice|grow my|more customers)\b/,
  // Writing something for the owner (a message, a post): the model writes it.
  /\b(write|draft|compose|caption|poster)\b/
);
/** Not about the shop at all (weather, cricket, the news): never answered with the shop's numbers. */
const OFF_TOPIC = any(/\b(rain|raining|weather|temperature|cricket|match|news|election|movie)\b/);

const MONEY_MADE = any(/\b(did i make|have i made|i made|made)\b/);
const FUTURE = any(
  /\b(will|expect|expected|expecting|predict|prediction|forecast|going to|gonna|likely)\b/,
  /అంచనా|వస్తాయి|వస్తారు/,
  /अनुमान|आएंगे|आयेंगे|आएगा|होगी|होगा|बिकेगा|बिकेगी|बिकेंगे/,
  /\b(aayenge|ayenge|vastayi|vastaayi|anchana|hoga|hogi)\b/
);
const TREND = any(/\b(down|drop|dropped|dropping|fall|fell|falling|going up|up or down|decrease|decreased|trend|better|worse)\b/, /తగ్గ|పెరిగ/, /घट|बढ़ी|बढ़ा/);

/**
 * How to get more business: Mitra's grow plan (features/mitra/grow.ts), from the shop's own records.
 * Checked before the app-question rule, since "how can I grow my business" is about the shop. Not
 * the Growth plan, which is billing.
 */
const GROW = any(
  /\b(grow|expand)\b(?!.*\b(plan|subscription)\b)/,
  /\b(get|bring|attract|find|win|more|new) (more |new )?(customers|clients|patients|orders|sales|business)\b.*\b(how|ways?|tips?|ideas?|help)\b|\b(how|ways?|tips?|ideas?|help)\b.*\b(get|bring|attract|find|win) (more|new) (customers|clients|patients|orders|sales|business)\b/,
  /\b(increase|boost|improve|double)\b.{0,20}\b(sales|orders|customers|business|income|revenue|footfall|patients)\b/,
  /\bwhat should i (do|focus on|work on) (today|next|now|first)\b/,
  /వ్యాపారం(\s+ఎలా)?\s+పెంచ|కస్టమర్లను?\s+(ఎలా\s+)?పెంచ|అమ్మకాలు(\s+ఎలా)?\s+పెంచ/,
  /(धंधा|बिक्री|ग्राहक|बिज़नेस|बिजनेस)\s+(कैसे\s+)?बढ़ा/,
  /\b(dhanda|bikri|business|grahak|customers?) (kaise |kese )?(badhau|badhaun|badhaye|badhayein|badhana)\b|\b(vyaparam|business|customers?) (ela )?penchali\b/
);

const RULES: [Topic, (t: string) => boolean][] = [
  ["unpaid", any(/\b(unpaid|not paid|hasn'?t paid|haven'?t paid|didn'?t pay|payment due|dues?|owes?|outstanding|to collect|collect|udhaa?r|baa?ki)\b/, /\bpayments?\b.*\bpending\b|\bpending\b.*\b(payments?|amount|money)\b/, /\b(to be collected|yet to (be )?collect(ed)?|not (yet )?collected|still to collect)\b/, /\b(paise|paisa|money) (nahi|nahin|not) (diye|diya|di|given|paid)\b/, /(డబ్బు|పైసలు).*ఇవ్వలేదు|ఇవ్వలేదు/, /(पैसे|पैसा).*नहीं (दिए|दिया|दी)/, /బాకీ|ఉధార్/, /उधार|बकाया/)],
  ["payments", any(/\b(upi|cash|card|gpay|google pay|phonepe|paytm|paid by|pay(ing)? by)\b/, /\bhow did (customers|people|they) pay\b/, /యూపీఐ|నగదు/, /यूपीआई|नकद|कैश/)],
  ["waiting", any(/\b(waiting|to accept|not (yet )?accepted|yet to accept|unaccepted|pending orders?|open orders?|running orders?|still open|in progress|new orders?)\b/, /\borders?\b.*\bpending\b/, /ఆర్డర్.*పెండింగ్|పెండింగ్ ఆర్డర్/, /ऑर्डर.*पेंडिंग|पेंडिंग ऑर्डर/, /వేచి/, /इंतज़ार|इंतजार/)],
  ["cancelled", any(/\b(cancel|cancell?ed|cancell?ations?|cancels|rejected|raddu)\b/, /రద్దు|క్యాన్సిల్|కేన్సిల్/, /रद्द|कैंसल|कैंसिल/)],
  ["ratings", any(/\b(ratings?|reviews?|stars?|feedback|rated|complaints?|(say|saying|said|think|feel) (of |about )(me|us|my)|happy with)\b/, /రేటింగ్|రివ్యూ/, /रेटिंग|रिव्यू|समीक्षा/)],
  ["offers", any(/\b(offers?|discounts?|coupons?|promo|codes?)\b/, /ఆఫర్|డిస్కౌంట్/, /ऑफर|डिस्काउंट|छूट/)],
  ["regulars", any(/\b(regulars?|stopped coming|not coming|haven'?t come|hasn'?t come|didn'?t come back|come back|coming back|bring back|lost customers?|missing customers?|customers? (i|we) (have )?lost|stopped (ordering|buying|visiting)|(haven'?t|hasn'?t|not) (visited|been back|returned)|haven'?t ordered|not ordered (in|for)|used to come|don'?t come any ?more|no longer come)\b/, /రావడం లేదు|రాలేదు/, /नहीं आ रहे|नहीं आए|नही आ रहे/, /\b(nahi|nahin) aa rahe\b|\b(raavadam|ravadam) ledu\b/)],
  ["price", any(/\b(price|prices|pricing|charg(e|es|ed|ing)|rates?|mrp|expensive|cheap|too (little|much) for)\b/, /ధర/, /कीमत|दाम/, /\b(dhara|keemat|kimat|daam)\b/)],
  ["bookings", any(/\b(bookings?|appointments?|patients?|slots?|next (appointment|booking|patient|customer))\b/, /అపాయింట్|బుకింగ్|రోగులు/, /बुकिंग|अपॉइंटमेंट|मरीज/)],
  ["prep", (t) => !MONEY_MADE(t) && PREP(t)],
  ["stock", any(/\b(stock|stocks|inventory|out of stock|sold out|run(ning)? out|running low|low|finished|left)\b/, /స్టాక్|నిల్వ|అయిపోయ/, /स्टॉक|खत्म|ख़त्म/, /\b(khatam|bacha|nilva)\b/)],
  ["average", any(/\b(average|avg|per order|per bill|per customer|ticket size|basket size)\b/, /సగటు/, /औसत/, /\b(sagatu|ausat)\b/)],
  ["forecast", (t) => FUTURE(t)],
  ["busy", any(/\b(busy|busiest|rush|peak|crowd|crowded|staff|staffing|helpers?|hours?|timings?|counter|two people|extra hands)\b/, /\b(what|which) (time|hour)\b|\bwhen do (most )?(orders|customers|people) come\b|\bkis (time|samay)\b/, /ఏ సమయం|ఏ టైమ్/, /किस समय|कब ज़्यादा|कब ज्यादा/, /రద్దీ/, /भीड/, /\b(raddi|bheed)\b/)],
  ["worst", any(/\b(least|worst|slow|slowest|not selling|isn'?t selling|doesn'?t sell|don'?t sell|lowest|dead stock|(nobody|no one|no-one) (buys|bought|orders|ordered|wants|picks)|never (sold|ordered))\b/, /తక్కువ అమ్ముడ/, /सबसे\s*कम/, /\bsabse kam\b/)],
  ["best", any(/\b(best|top|popular|most (sold|selling|ordered|bought|liked)|(sold|sell|sells|selling|ordered|bought) (the )?most|sells? (the )?most|selling (the )?most|best ?sellers?|highest|number one)\b/, /ఎక్కువ(గా)? అమ్ముడ/, /सबसे\s*(ज|अधिक)/, /\bsabse (zyada|jyada)\b|\bekkuva ammudu\b/)],
  ["customers", any(/\b(customers?|clients?|footfall|walk-?ins?|visitors?)\b/, /కస్టమర్/, /ग्राहक/, /\bgrahak\b/)]
];

const PREP = any(
  /\b(should i|do i need to|need to|have to|how much to|how many to) (buy|purchase|bring|get|stock)\b/,
  /\b(should i|do i need to|need to|how much to) keep\b(?!.*\b(people|staff|helpers?|counters?|open)\b)/,
  /\b(make|prepare|prep|cook|batter|grind|stock up|keep ready|reorder|order more|tayaru|tayar|tayyar|banau|banaun|banana|banaoon|cheyali|maal|saamaan|samaan)\b/,
  /माल|सामान/,
  /తయారు|వండాలి/,
  /बनाऊं|बनाऊँ|बनाना|बनाएं|तैयार|पकाना/
);
/** Stock asked about for a coming day is about what to make or buy. */
const STOCK_WORD = any(/\b(stock|inventory)\b/, /స్టాక్/, /स्टॉक/);

const ORDER_WORD = any(/\b(orders?|bills?|deliver(y|ies)|visits?)\b/, /ఆర్డర్/, /ऑर्डर|आर्डर/);
const COUNT_WORD = any(/\b(how many|how much|number of|count|enni|kitne|kitni)\b/, /ఎన్ని/, /कितने|कितनी/);
const MONEY_WORD = any(
  /\bhow (did|was|is|has) (today|the day|my day|business|the week|this week|yesterday)( been)?( go(ing)?)?\b/,
  /\b(sales?|sell|sold|revenue|earn|earned|earnings?|income|collection|business|turnover|money|amount|made|make|total|hisaa?b|kamai|kamaya|bikri|becha|bika|biki|ammakalu|ammakam|ammanu|ammina|aadayam|dhanda)\b/,
  /అమ్మకాలు|అమ్మకం|అమ్మా|అమ్మిన|ఆదాయం|సంపాదన|సంపాదించ|వ్యాపారం|ఎంత వచ్చ/,
  /बिक्री|कमाई|बेचा|बिका|बिके|बिकेगा|बिकेगी|आमदनी|धंधा/
);

function topicOf(t: string): Topic | null {
  for (const [topic, test] of RULES) {
    if (topic === "forecast" && !(test(t) && (ORDER_WORD(t) || MONEY_WORD(t) || /\b(busy|busiest)\b/.test(t) || TOMORROW(t) || WEEK(t) || /\b(expect|forecast|predict)\b/.test(t)))) continue;
    if (topic === "stock" && test(t) && STOCK_WORD(t) && TOMORROW(t)) return "prep";
    if (test(t)) return topic;
  }
  const orders = ORDER_WORD(t);
  const money = MONEY_WORD(t) || MONEY_MADE(t);
  if (TOMORROW(t) && (orders || money)) return "forecast";
  if (TOMORROW(t) && COUNT_WORD(t)) return "prep";
  if (orders && (COUNT_WORD(t) || !money)) return "orders";
  if (money || TREND(t)) return "sales";
  return null;
}

const clean = (q: string) => q.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

export function scriptOf(q: string): Understood["script"] {
  if (/[ఀ-౿]/.test(q)) return "te";
  if (/[ऀ-ॿ]/.test(q)) return "hi";
  if (/[ঀ-෿]/.test(q)) return "other";
  return "latin";
}

/** The days a message names ("yesterday", "last week"), with or without a topic: for follow-ups like "and yesterday?". */
export function periodIn(question: string): Period | null {
  return periodOf(clean(question), null);
}

/**
 * Questions that need thinking, not only counting: why something happened, advice, plans,
 * comparisons and writing. The language model answers these when it can, from the shop's facts;
 * the numbers answer stays as the fallback.
 */
const THINKING = any(
  /\b(why|reasons?|explain|suggest|suggestions?|advice|advise|tips?|ideas?|improve|increase|boost|grow|reduce|cut down|strategy|plan for|compare|comparison|analy[sz]e|analysis|insights?|recommend|recommendations?|what should i do|how can i|how do i|how to|write|draft|compose|caption|poster|translate|summari[sz]e|summary)\b/,
  /\b(kyun|kyon|kyu|kyo|enduku|salah|sujhav|badhau|badhaun|badhaye|badhayein|penchali|ela penchali)\b/,
  /ఎందుకు|సలహా|ఐడియా|ఎలా పెంచాలి|రాసి ఇవ్వు|రాయండి/,
  /क्यों|क्यूँ|सलाह|सुझाव|कैसे बढ़ा|आइडिया|लिखो|लिखिए|लिख दो/
);

export function needsThinking(question: string): boolean {
  return THINKING(clean(question));
}

export function understand(question: string): Understood {
  const t = clean(question);
  const script = scriptOf(t);
  if (OFF_TOPIC(t)) return { topic: null, period: null, script };
  if (GROW(t)) return { topic: "grow", period: null, script };
  if (ABOUT_APP(t) && !periodOf(t, null)) return { topic: null, period: null, script };
  const topic = topicOf(t);
  let period = topic ? periodOf(t, topic) : null;
  if (!period && topic === "sales" && TREND(t)) period = "week";
  return { topic, period, script };
}

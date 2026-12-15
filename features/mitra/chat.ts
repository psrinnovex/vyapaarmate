import type { ShopKind } from "../sync/model";

/**
 * Mitra's everyday conversation: hello, how are you, thanks, bye, okay, who are you, are you a
 * person, what can I ask. Answered on the device from a fixed set of replies, in the message's own
 * language and script (English, Telugu, Hindi, and Telugu or Hindi typed in English letters), so
 * it works with no network and never uses one of the plan's questions. A message is small talk
 * only when every word in it is small talk ("hi, sales today?" is a question about sales). Rules,
 * not a model: the same message always gets the same reply, and chat.test.ts checks them.
 */

export type ChatIntent = "hello" | "how" | "thanks" | "bye" | "ack" | "who" | "human" | "help";
/** The reply's language: English, Telugu or Hindi in their scripts, or Telugu or Hindi typed in English letters. */
export type ChatLang = "en" | "te" | "hi" | "te-latn" | "hi-latn";
type Time = "morning" | "afternoon" | "evening" | "night";

export interface SmallTalk {
  intent: ChatIntent;
  lang: ChatLang;
  text: string;
}

type Hint = "en" | "te" | "hi" | null;
interface Phrase {
  words: string[];
  intent: ChatIntent | null;
  hint: Hint;
  time?: Time;
}

const list = (intent: ChatIntent | null, hint: Hint, phrases: string, time?: Time): Phrase[] =>
  phrases.split("|").map((p) => ({ words: p.trim().split(" "), intent, hint, ...(time ? { time } : {}) }));

/** Every phrase Mitra treats as small talk, with what it means and the language it hints at. */
const PHRASES: Phrase[] = [
  ...list("hello", "en", "hi|hey|hello|helo|hallo|hai|hola|yo|greetings|howdy|hi there|hey there|hello there"),
  ...list("hello", "en", "good morning|gm|morning", "morning"),
  ...list("hello", "en", "good afternoon", "afternoon"),
  ...list("hello", "en", "good evening|evening", "evening"),
  ...list("hello", "hi", "namaste|namastey|namaskar|ram ram|pranam|salaam|salam|assalamualaikum|adaab"),
  ...list("hello", "te", "namaskaram|namaskaramu|namaskaralu"),
  ...list("hello", "te", "నమస్కారం|నమస్కారాలు|నమస్తే|హాయ్|హలో|హలో అండి"),
  ...list("hello", "te", "శుభోదయం", "morning"),
  ...list("hello", "hi", "नमस्ते|नमस्कार|प्रणाम|राम राम|हाय|हेलो|हैलो"),
  ...list("hello", "hi", "सुप्रभात|गुड मॉर्निंग", "morning"),
  ...list(
    "how",
    "en",
    "how are you|how r u|how ru|how are u|how r you|hru|how are you doing|how r u doing|how you doing|how are things|how is it going|hows it going|how's it going|whats up|what's up|wassup|sup|how do you do|how have you been|you good|are you ok|are you okay|are you fine|how is your day|how's your day|how was your day|how are you today"
  ),
  ...list("how", "hi", "kaise ho|kaise hai|kaise hain|kaisa hai|kaise ho aap|aap kaise ho|aap kaise hain|kya haal hai|kya haal|kya hal hai|kya hal|haal chaal|hal chal|sab theek|sab thik|sab badhiya|kaisa chal raha hai"),
  ...list("how", "te", "ela unnaru|ela unnav|ela unnavu|ela unnaav|ela vunnaru|bagunnara|baagunnara|bagunnava|baagunnava|bagunnaru|em chestunnav|em chestunnaru|emi chestunnaru|antha bagundha|anta bagunda"),
  ...list("how", "te", "ఎలా ఉన్నారు|ఎలా ఉన్నావు|ఎలా ఉన్నావ్|బాగున్నారా|బాగున్నావా|ఏం చేస్తున్నారు|ఏం చేస్తున్నావు|అంతా బాగుందా"),
  ...list("how", "hi", "कैसे हो|कैसे हैं|कैसे हो आप|आप कैसे हैं|आप कैसे हो|क्या हाल है|क्या हाल|सब ठीक|सब ठीक है|कैसा चल रहा है"),
  ...list("thanks", "en", "thanks|thank you|thank u|thanku|thankyou|thx|tq|ty|thanks a lot|thank you so much|thanks so much|many thanks|much appreciated"),
  ...list("thanks", "hi", "shukriya|dhanyavaad|dhanyawad|dhanyavad|dhanyawaad|bahut shukriya|bahut dhanyavaad"),
  ...list("thanks", "te", "dhanyavadalu|dhanyavaadalu|thanks andi"),
  ...list("thanks", "te", "ధన్యవాదాలు|ధన్యవాదం|థాంక్స్|థ్యాంక్స్|థాంక్యూ|థ్యాంక్యూ"),
  ...list("thanks", "hi", "धन्यवाद|शुक्रिया|बहुत धन्यवाद|बहुत शुक्रिया|थैंक्स|थैंक यू"),
  ...list("bye", "en", "bye|bye bye|goodbye|good bye|see you|see ya|see you later|later|take care|tata|ta ta|cya"),
  ...list("bye", "en", "good night|gn", "night"),
  ...list("bye", "hi", "alvida|phir milte hain|phir milenge|chalta hoon|chalti hoon"),
  ...list("bye", "te", "velthanu|veltanu|vellosta|malli kaluddam|untanu"),
  ...list("bye", "te", "బై|వెళ్తాను|వెళ్ళొస్తా|మళ్ళీ కలుద్దాం|ఉంటాను"),
  ...list("bye", "te", "శుభరాత్రి", "night"),
  ...list("bye", "hi", "अलविदा|फिर मिलते हैं|बाय|चलता हूँ|चलती हूँ"),
  ...list("bye", "hi", "शुभ रात्रि|गुड नाइट", "night"),
  ...list("ack", "en", "ok|okay|okk|okey|k|kk|fine|cool|nice|good|great|super|awesome|alright|all right|got it|understood|noted|sure|yes|yeah|yep|hmm|hm|ohh|oh|ok then|okay then|perfect|very good|wow"),
  ...list("ack", "hi", "acha|accha|achha|acchha|theek hai|thik hai|theek|thik|haan|haa|ji haan|badhiya|sahi hai"),
  ...list("ack", "te", "sare|saree|sari|avunu|manchidi|baagundi|bagundi|ok andi|sare andi"),
  ...list("ack", "te", "సరే|అవును|మంచిది|బాగుంది|ఓకే|సూపర్"),
  ...list("ack", "hi", "ठीक है|ठीक|अच्छा|हाँ|हां|बढ़िया|सही है|ओके"),
  ...list(
    "who",
    "en",
    "who are you|who r u|what are you|what is your name|whats your name|what's your name|your name|introduce yourself|what is mitra|who is mitra|who made you|who built you|who created you|tell me about yourself"
  ),
  ...list("who", "hi", "tum kaun ho|aap kaun ho|aap kaun hain|tumhara naam kya hai|aapka naam kya hai|aap kya ho"),
  ...list("who", "te", "nuvvu evaru|meeru evaru|nee peru enti|mee peru enti|nee peru emiti|mee peru emiti"),
  ...list("who", "te", "నువ్వు ఎవరు|మీరు ఎవరు|నీ పేరు ఏంటి|మీ పేరు ఏంటి|నీ పేరు ఏమిటి|మీ పేరు ఏమిటి"),
  ...list("who", "hi", "तुम कौन हो|आप कौन हैं|आप कौन हो|तुम्हारा नाम क्या है|आपका नाम क्या है"),
  ...list(
    "human",
    "en",
    "are you human|are you a human|are you a person|are you a real person|are you real|are you a bot|are you a robot|are you ai|are you an ai|are you a machine|is this a bot|is this a real person|am i talking to a person|am i talking to a human|am i talking to a bot|human or bot|bot or human"
  ),
  ...list("human", "hi", "kya tum insaan ho|kya aap insaan ho|tum insaan ho|aap insaan ho|kya tum robot ho|kya aap robot ho"),
  ...list("human", "te", "nuvvu manishiva|meeru manishaa|meeru manishena|nuvvu robot aa"),
  ...list("human", "te", "నువ్వు మనిషివా|మీరు మనిషా|మీరు మనిషేనా"),
  ...list("human", "hi", "क्या तुम इंसान हो|क्या आप इंसान हैं|तुम इंसान हो|आप इंसान हैं"),
  ...list(
    "help",
    "en",
    "help|help me|what can you do|what do you do|how can you help|how can you help me|what can i ask|what can i ask you|what should i ask|what to ask|how does this work|how to use this|how do i use this|options|examples|show examples|start|get started"
  ),
  ...list("help", "hi", "kya kar sakte ho|aap kya kar sakte ho|madad|madad karo|help karo|kya poochu|kya puchu"),
  ...list("help", "te", "emi cheyagalavu|em cheyagalavu|emi adagali|em adagali|sahayam|help cheyyi"),
  ...list("help", "te", "ఏమి చేయగలవు|ఏం చేయగలవు|ఏమి అడగాలి|ఏం అడగాలి|సహాయం"),
  ...list("help", "hi", "क्या कर सकते हो|आप क्या कर सकते हैं|मदद|मदद करो|क्या पूछूँ|क्या पूछूं"),
  // Words that only address Mitra or soften the message: they change nothing.
  ...list(null, "en", "mitra|mithra|bro|brother|sir|madam|maam|boss|dear|buddy|friend|there|again|so|very|much|too|all|please|pls|plz|and|also|now|today|ya"),
  ...list(null, "hi", "ji|bhai|bhaiya|didi|yaar|dost|aap|tum|mitr"),
  ...list(null, "te", "anna|akka|garu|gaaru|andi|babu|ra|amma"),
  ...list(null, "te", "మిత్ర|మిత్రా|అండి|గారు|అన్నా|అన్న|అక్కా|బాబు|ఈరోజు"),
  ...list(null, "hi", "जी|भाई|भैया|मित्र|यार|दोस्त|और|आज")
].sort((a, b) => b.words.length - a.words.length);

/** Lower case, no punctuation or emoji, letters said over and over said once ("hiii" is "hi"). */
function normalise(message: string) {
  return message
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[\u200c\u200d]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}' ]+/gu, " ")
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function phrasesIn(text: string): Phrase[] | null {
  const words = text.split(" ").filter(Boolean);
  const found: Phrase[] = [];
  for (let i = 0; i < words.length; ) {
    const hit = PHRASES.find((p) => p.words.every((w, j) => words[i + j] === w));
    if (!hit) return null;
    found.push(hit);
    i += hit.words.length;
  }
  return found;
}

const ORDER: ChatIntent[] = ["human", "who", "help", "how", "bye", "thanks", "hello", "ack"];

/** What a shop can always ask: the same questions the Ask screen offers, by kind of business. */
function examples(kind: ShopKind | undefined) {
  if (kind === "clinic") return ["How many patients today", "Next appointments", "Who hasn't paid", "Busy hours"];
  if (kind === "salon") return ["Bookings today", "Sales this week", "Who hasn't paid", "Regulars to bring back"];
  if (kind === "kirana") return ["Sales today", "What is running low", "Best sellers this week", "Who hasn't paid"];
  return ["Sales today", "What should I make tomorrow", "Best sellers this week", "Who hasn't paid"];
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

/** Mitra's replies. Plain text, no emoji, no exclamation marks. */
function replies(lang: ChatLang, kind: ShopKind | undefined): Record<ChatIntent, string> & { hi: string; thanksShort: string; times: Record<Time, string> } {
  const ask = examples(kind).map(lower).join(", ");
  switch (lang) {
    case "te":
      return {
        hi: "నమస్కారం.",
        thanksShort: "సంతోషం.",
        times: { morning: "శుభోదయం.", afternoon: "నమస్కారం.", evening: "శుభ సాయంత్రం.", night: "శుభరాత్రి." },
        hello: "నేను మిత్ర, మీ షాప్ సహాయకుడిని. మీ అమ్మకాలు, ఆర్డర్లు, ఐటమ్స్, కస్టమర్లు, చెల్లింపుల గురించి ఏమైనా అడగండి.",
        how: "నేను బాగున్నాను, అడిగినందుకు ధన్యవాదాలు. ఈ రోజు వ్యాపారం ఎలా ఉంది? మీ అమ్మకాలు లేదా ఆర్డర్ల గురించి అడగండి, చెప్తాను.",
        thanks: "సంతోషం. ఇంకా ఏమైనా కావాలంటే అడగండి.",
        bye: "సరే, మళ్ళీ కలుద్దాం. ఎప్పుడు కావాలన్నా నేను ఇక్కడే ఉంటాను.",
        ack: "సరే. మీ షాప్ గురించి ఏమైనా కావాలంటే అడగండి.",
        who: "నేను మిత్ర, VyapaarMate యొక్క AI సహాయకుడిని. మీ షాప్ రికార్డుల నుండే జవాబు ఇస్తాను: అమ్మకాలు, ఆర్డర్లు, ఐటమ్స్, కస్టమర్లు, చెల్లింపులు. వేరే షాపుల డేటా చూడను, మీ డేటా ఎవరికీ ఇవ్వను.",
        human: "నేను AI సహాయకుడిని, మనిషిని కాదు. మనిషితో మాట్లాడాలంటే More లో Help తెరిచి VyapaarMate టీమ్‌కి రాయండి.",
        help: "ఇలా అడగండి: ఈరోజు అమ్మకాలు ఎంత, ఈ వారం అమ్మకాలు, ఎవరు డబ్బు ఇవ్వలేదు, రద్దీ ఎప్పుడు ఉంటుంది. తెలుగు, హిందీ లేదా ఇంగ్లీష్‌లో, టైప్ చేసి లేదా మాట్లాడి అడగొచ్చు."
      };
    case "hi":
      return {
        hi: "नमस्ते।",
        thanksShort: "खुशी हुई।",
        times: { morning: "सुप्रभात।", afternoon: "नमस्ते।", evening: "शुभ संध्या।", night: "शुभ रात्रि।" },
        hello: "मैं मित्र हूँ, आपकी दुकान का सहायक। अपनी बिक्री, ऑर्डर, आइटम, ग्राहक या भुगतान के बारे में कुछ भी पूछिए।",
        how: "मैं ठीक हूँ, पूछने के लिए धन्यवाद। आज धंधा कैसा चल रहा है? अपनी बिक्री या ऑर्डर के बारे में पूछिए, मैं बताता हूँ।",
        thanks: "आपका स्वागत है। और कुछ जानना हो तो पूछिए।",
        bye: "ठीक है, फिर मिलते हैं। जब भी ज़रूरत हो, मैं यहीं हूँ।",
        ack: "ठीक है। दुकान के बारे में कुछ भी जानना हो तो पूछिए।",
        who: "मैं मित्र हूँ, VyapaarMate का AI सहायक। मैं आपकी दुकान के अपने रिकॉर्ड से जवाब देता हूँ: बिक्री, ऑर्डर, आइटम, ग्राहक और भुगतान। मैं दूसरी दुकानों का डेटा नहीं देखता और आपका डेटा किसी को नहीं देता।",
        human: "मैं AI सहायक हूँ, इंसान नहीं। किसी व्यक्ति से बात करनी हो तो More में Help खोलकर VyapaarMate टीम को लिखिए।",
        help: "ऐसे पूछिए: आज कितनी बिक्री हुई, इस हफ्ते की बिक्री, किसने पैसे नहीं दिए, भीड़ कब होती है। हिंदी, तेलुगु या अंग्रेज़ी में, लिखकर या बोलकर पूछ सकते हैं।"
      };
    case "te-latn":
      return {
        hi: "Namaskaram.",
        thanksShort: "Santosham.",
        times: { morning: "Good morning.", afternoon: "Namaskaram.", evening: "Good evening.", night: "Good night." },
        hello: "Nenu Mitra, mee shop sahayakudini. Mee sales, orders, items, customers, payments gurinchi emaina adagandi.",
        how: "Nenu baagunnanu, adiginanduku thanks. Ee roju business ela undi? Mee sales leda orders gurinchi adagandi, chepta.",
        thanks: "Santosham. Inka emaina kavalante adagandi.",
        bye: "Sare, malli kaluddam. Eppudu kavalanna nenu ikkade untanu.",
        ack: "Sare. Mee shop gurinchi emaina kavalante adagandi.",
        who: "Nenu Mitra, VyapaarMate AI sahayakudini. Mee shop records nunche javabu istanu: sales, orders, items, customers, payments. Vere shops data chudanu, mee data evariki ivvanu.",
        human: "Nenu AI sahayakudini, manishini kaadu. Manishitho matladalante More lo Help teruchi VyapaarMate team ki rayandi.",
        help: `Ila adagandi: ${ask}. Telugu, Hindi leda English lo, type chesi leda matladi adagavachu.`
      };
    case "hi-latn":
      return {
        hi: "Namaste.",
        thanksShort: "Khushi hui.",
        times: { morning: "Good morning.", afternoon: "Namaste.", evening: "Good evening.", night: "Good night." },
        hello: "Main Mitra hoon, aapki dukaan ka sahayak. Apni sales, orders, items, customers ya payments ke baare mein kuch bhi poochiye.",
        how: "Main theek hoon, poochne ke liye shukriya. Aaj dhandha kaisa chal raha hai? Apni sales ya orders ke baare mein poochiye, main batata hoon.",
        thanks: "Aapka swagat hai. Aur kuch jaanna ho to poochiye.",
        bye: "Theek hai, phir milte hain. Jab bhi zaroorat ho, main yahin hoon.",
        ack: "Theek hai. Dukaan ke baare mein kuch bhi jaanna ho to poochiye.",
        who: "Main Mitra hoon, VyapaarMate ka AI sahayak. Main aapki dukaan ke apne records se jawab deta hoon: sales, orders, items, customers aur payments. Main doosri dukaanon ka data nahi dekhta aur aapka data kisi ko nahi deta.",
        human: "Main AI sahayak hoon, insaan nahi. Kisi vyakti se baat karni ho to More mein Help kholkar VyapaarMate team ko likhiye.",
        help: `Aise poochiye: ${ask}. Hindi, Telugu ya English mein, likhkar ya bolkar pooch sakte hain.`
      };
    default:
      return {
        hi: "Hello.",
        thanksShort: "Happy to help.",
        times: { morning: "Good morning.", afternoon: "Good afternoon.", evening: "Good evening.", night: "Good night." },
        hello: "I'm Mitra, your shop's assistant. Ask me anything about your sales, orders, items, customers or payments.",
        how: "I'm doing well, thank you for asking. How is business today? Ask me about your sales or orders and I'll tell you.",
        thanks: "You're welcome. Ask me anything else whenever you need.",
        bye: "Goodbye. I'm here whenever you need me.",
        ack: "Okay. Ask me anything about your shop whenever you need.",
        who: "I'm Mitra, VyapaarMate's AI assistant. I answer from your shop's own records: sales, orders, items, customers and payments. I never look at other shops' data and never share yours.",
        human: "I'm an AI assistant, not a person. To reach a person, open Help under More and write to the VyapaarMate team.",
        help: `You can ask me things like: ${ask}. Ask in English, Telugu or Hindi, by typing or speaking. I answer from your shop's own records, nothing from other shops.`
      };
  }
}

/**
 * Mitra's reply when a message is only small talk, or null when it asks for something. After a
 * reply that asked the person a question (`followUp`), "okay" and "yes" are answers to it, so
 * they go to whoever asked: null.
 */
export function smallTalk(message: string, opts: { kind?: ShopKind; followUp?: boolean } = {}): SmallTalk | null {
  const text = normalise(message);
  // Other Indian scripts (Bengali to Malayalam, not Telugu): the language model answers those.
  if (!text || /[\u0980-\u0BFF\u0C80-\u0DFF]/.test(text)) return null;
  const found = phrasesIn(text);
  if (!found) return null;
  const intents = new Set(found.map((p) => p.intent).filter((i): i is ChatIntent => i !== null));
  const intent = ORDER.find((i) => intents.has(i));
  if (!intent || (intent === "ack" && opts.followUp)) return null;

  const script = /[ఀ-౿]/.test(text) ? "te" : /[ऀ-ॿ]/.test(text) ? "hi" : "latin";
  const hints = new Set(found.map((p) => p.hint));
  const lang: ChatLang = script !== "latin" ? script : hints.has("te") ? "te-latn" : hints.has("hi") ? "hi-latn" : "en";
  const r = replies(lang, opts.kind);
  const time = found.find((p) => p.time)?.time;
  const greeted = intents.has("hello");

  let reply: string;
  if (intent === "hello") reply = `${time ? r.times[time] : r.hi} ${r.hello}`;
  else if (intent === "bye") reply = `${intents.has("thanks") ? `${r.thanksShort} ` : ""}${time === "night" ? `${r.times.night} ` : ""}${r.bye}`;
  else if (greeted && (intent === "how" || intent === "who" || intent === "help" || intent === "human")) reply = `${time ? r.times[time] : r.hi} ${r[intent]}`;
  else reply = r[intent];
  return { intent, lang, text: reply };
}

/** The language of Mitra's fixed replies to a message: Telugu or Hindi by script, otherwise English. */
export function scriptLang(text: string): "en" | "te" | "hi" {
  return /[\u0C00-\u0C7F]/.test(text) ? "te" : /[\u0900-\u097F]/.test(text) ? "hi" : "en";
}

const OPENING = {
  en: {
    greet: { morning: "Good morning.", afternoon: "Good afternoon.", evening: "Good evening.", night: "Hello." },
    who: "I'm Mitra, your shop's assistant.",
    ask: "Ask me about your sales, orders, items, customers and payments, or how to do something in VyapaarMate."
  },
  te: {
    greet: { morning: "శుభోదయం.", afternoon: "నమస్కారం.", evening: "శుభ సాయంత్రం.", night: "నమస్కారం." },
    who: "నేను మిత్ర, మీ షాప్ సహాయకుడిని.",
    ask: "మీ అమ్మకాలు, ఆర్డర్లు, ఐటమ్స్, కస్టమర్లు, చెల్లింపుల గురించి, లేదా VyapaarMate లో ఏదైనా ఎలా చేయాలో అడగండి."
  },
  hi: {
    greet: { morning: "सुप्रभात।", afternoon: "नमस्ते।", evening: "शुभ संध्या।", night: "नमस्ते।" },
    who: "मैं मित्र हूँ, आपकी दुकान का सहायक।",
    ask: "अपनी बिक्री, ऑर्डर, आइटम, ग्राहक और भुगतान के बारे में, या VyapaarMate में कुछ कैसे करें, यह पूछिए।"
  }
} as const;

/** The time of day for a greeting, from the hour in India. */
export function timeOfDay(hour: number): Time {
  return hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : hour >= 17 && hour < 22 ? "evening" : "night";
}

/** Mitra's first message when a conversation opens: a greeting for the time of day, who Mitra is, today in one line, and what to ask. */
export function opening(lang: "en" | "te" | "hi", hour: number, today: string) {
  const o = OPENING[lang];
  return [o.greet[timeOfDay(hour)], o.who, today, o.ask].filter(Boolean).join(" ");
}

/** Mitra's reply to a message holding a code, PIN, password or card, bank or Aadhaar number, which is never sent anywhere. */
export const SECRET_REPLY = {
  en: "Please don't share sign-in codes, PINs, passwords, or card, bank or Aadhaar numbers with anyone, Mitra included. I haven't sent this message anywhere. If it was a PIN or password, change it now.",
  te: "దయచేసి OTP, PIN, పాస్‌వర్డ్, కార్డ్, బ్యాంక్ లేదా ఆధార్ నంబర్లను ఎవరితోనూ పంచుకోకండి, మిత్రతో కూడా. ఈ మెసేజ్‌ను నేను ఎక్కడికీ పంపలేదు. అది PIN లేదా పాస్‌వర్డ్ అయితే, వెంటనే మార్చండి.",
  hi: "कृपया OTP, PIN, पासवर्ड, कार्ड, बैंक या आधार नंबर किसी से शेयर न करें, मित्र से भी नहीं। मैंने यह मैसेज कहीं नहीं भेजा। अगर यह PIN या पासवर्ड था, तो उसे अभी बदल दीजिए।"
} as const;

/** Mitra's reply to a message with no words in it ("???", "12"). */
export const UNCLEAR_REPLY = "I didn't catch that. Ask about your sales, orders, items, customers or payments, or how to do something in VyapaarMate.";

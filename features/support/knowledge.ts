import { FOUNDING, FOUNDING_PRO_MONTHLY, LIMITS, MONTHLY_PRICE, rupees } from "../billing/plans";

/**
 * What Mitra knows for support: VyapaarMate's own help, in the same words as the help centre
 * (screens/site/parts/help-articles.ts), the refund and cancellation rules (features/legal.ts) and
 * the plans (features/billing/plans.ts). Every answer names a screen or button that exists. Shared
 * by the website and the phone apps; features/support/mitra.ts picks the entry.
 */

export type Asker = "customer" | "owner";

/** Why a person from VyapaarMate support is needed. */
export type Reason = "person" | "safety" | "fraud" | "account" | "legal" | "money" | "order" | "bug" | "upset" | "stuck" | "unknown" | "language";

export interface Entry {
  id: string;
  for: Asker[];
  /** What it is about, in a few words: the ticket's subject if the asker hands over. */
  title: string;
  /** When the question is about this. */
  test: (t: string) => boolean;
  answer: string;
  /** A page with more (a website path), and its link words. */
  href?: string;
  link?: string;
  /** Offer a person with this answer, for this reason (a money or order problem a shop has to fix). */
  offer?: Reason;
}

type Test = RegExp | ((t: string) => boolean);
const any =
  (...tests: Test[]) =>
  (t: string) =>
    tests.some((test) => (test instanceof RegExp ? test.test(t) : test(t)));
const all =
  (...tests: Test[]) =>
  (t: string) =>
    tests.every((test) => (test instanceof RegExp ? test.test(t) : test(t)));

const plan = (id: "growth" | "pro") => `${rupees(MONTHLY_PRICE[id])} a month`;
const count = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-IN") : "unlimited");

// ---------- words used by several entries ----------

const PAID = any(/\b(paid|payed|pay(ment)?|payments|upi|gpay|phonepe|paytm|money|amount|debited|deducted)\b/, /పే చేశా|పేమెంట్|డబ్బు|పైసలు/, /पेमेंट|भुगतान|पैसे|पैसा/, /\b(paise|paisa|dabbulu|pemant)\b/);
const WAITING = any(/\b(waiting|pending|not confirmed|unconfirmed|still says|shows waiting|not accepted|no confirmation|(hasn'?t|has not|didn'?t|did not|not) (yet )?confirm(ed)?)\b/, /వెయిటింగ్|పెండింగ్/, /पेंडिंग|इंतज़ार|इंतजार/);
const TWICE = any(/\b(twice|two times|2 times|double|duplicate|paid again|charged again|extra payment|second payment|two payments|2 payments|both payments)\b/, /రెండు సార్లు/, /दो बार/, /\b(do baar|do bar|rendu sarlu)\b/);
const CUT = any(/\b(debited|deducted|cut|gone|went|left my account|money left)\b/, /కట్ అయ|పోయాయి|పోయింది/, /कट गए|कट गया|कट गये|चले गए/, /\b(kat gaye|kat gaya|kat gya|poyayi|poyindi)\b/);
const FAILED = any(/\b(failed|failure|declined|not (placed|created|gone through|went through)|didn'?t go through|did not go through|no order|order not placed)\b/, /ఫెయిల్/, /फेल|फ़ेल/, /\b(fail ho|fail ayy)\b/);
const REFUND = any(/\b(refunds?|refunded|money back|get my money|return (my )?money|paid back|where('?s| is) my (money|amount))\b/, /రిఫండ్|వాపస్/, /रिफंड|वापस/, /\b(wapas|vapas|vaapas|waapas)\b/);
const NOT_GOT = any(/\b(not (yet )?(received|got|come|came|credited|returned|refunded)|haven'?t (got|received)|didn'?t (get|receive|come)|never (got|received|came)|still (no|not|waiting)|no refund|where is my refund|how long)\b/, /రాలేదు/, /नहीं आया|नहीं आए|नही आया|नहीं मिला/, /\b(nahi aaya|nahi aya|nahin aaya|nahi mila|raledu|raaledu)\b/);
const CANCEL = any(/\b(cancel|cancell?ed|cancell?ing|cancell?ation|call off|reject|rejected|decline|declined)\b/, /క్యాన్సిల్|రద్దు/, /कैंसल|रद्द/, /\b(raddu|cancil)\b/);
const BOOKING = any(/\b(booking|bookings|appointment|appointments|slot|slots|reschedule|haircut|salon)\b/, /బుకింగ్|అపాయింట్/, /बुकिंग|अपॉइंटमेंट/);
const ORDER = any(/\b(order|orders|food|parcel|items?)\b/, /ఆర్డర్/, /ऑर्डर/);
const SHOP_SIDE = any(/\b(customer|customers|my shop|our shop|counter|staff)\b/);

// ---------- customers ----------

const CUSTOMER: Entry[] = [
  {
    id: "c-paid-twice",
    for: ["customer"],
    title: "Paid twice",
    test: all(TWICE, any(PAID, /\b(charged|paid)\b/)),
    answer:
      "Both payments went to the shop's own bank account, and the shop sees both next to your order. Show the counter both UPI reference numbers from your UPI app, and the shop returns the extra payment to the same UPI ID. If it isn't returned within 2 days, we follow it up with the shop",
    href: "/help/paid-twice",
    link: "Paid twice by mistake",
    offer: "money"
  },
  {
    id: "c-payment-failed",
    for: ["customer"],
    title: "Money left my account but the payment failed",
    test: all(PAID, CUT, any(FAILED, /\b(but no order|order (is )?not (there|showing)|nothing happened)\b/)),
    answer:
      "When a payment fails, your bank reverses it on its own; for UPI this is usually by the next working day, under the Reserve Bank of India's rules. Don't pay again for the same order until you see it on the order page",
    href: "/refunds",
    link: "How refunds work",
    offer: "money"
  },
  {
    id: "c-paid-waiting",
    for: ["customer"],
    title: "Paid, but the order still says waiting",
    test: any(all(PAID, WAITING), /\b(paid|payment done|money sent)\b.*\b(shop|they) (says?|said|didn'?t|did not|hasn'?t|has not)\b/, /\bshop (says|said) .*(didn'?t|not) (arrive|come|get|receive)/),
    answer:
      "Your UPI payment goes straight to the shop's bank account. The shop checks their bank app and taps Received, and then your order says Confirmed by shop; during a rush this takes a few minutes. Don't pay again: show the counter the UPI reference from your UPI app, or send it from the order page. Still waiting after 15 minutes? Tap Report a problem on the order",
    href: "/help/accept-an-order",
    link: "I paid, but my order still says waiting",
    offer: "money"
  },
  {
    id: "c-refund",
    for: ["customer"],
    title: "Refund",
    test: REFUND,
    answer:
      "The shop refunds you, because your money went straight to the shop. A UPI payment made to the shop comes back to the same UPI account. Payments through a shop's online payment account are refunded automatically when the order is cancelled, and banks usually take 5 to 7 working days. When a paid order is cancelled, the whole amount comes back, the ₹5 handling fee too",
    href: "/refunds",
    link: "Refunds and cancellations"
  },
  {
    id: "c-not-collected",
    for: ["customer"],
    title: "Marked as not collected",
    test: any(/\b(said|says|marked|shows?) (that )?i (never|didn'?t|did not) (pick(ed)? (it )?up|collect(ed)?|come|came)\b/, /\b(not collected|no[- ]?show|marked (me )?(as )?(missed|absent)|says i (didn'?t|did not) (come|collect|pick)|i collected it|i did collect|i picked (it )?up)\b/, /\bmissed\b.*\b(booking|appointment)\b.*\b(but|i (was|came|went))\b/),
    answer:
      "If a shop marked your order or booking as not collected but you did collect it, open it from your orders and tap I collected it, within 7 days. The VyapaarMate team then checks it with the shop, and it isn't counted against you meanwhile",
    offer: "order"
  },
  {
    id: "c-order-wrong",
    for: ["customer"],
    title: "Problem with an order",
    test: any(
      /\b(order|food|parcel|delivery( boy| person| guy)?|rider)\b.*\b(never|didn'?t|did not|hasn'?t|has not|not) (come|came|arrive|arrived|reach|reached|deliver|delivered)\b/,
      /\b(charged (more|extra)|overcharged|more than the (menu )?price|wrong (amount|price|bill))\b/,
      /\b(missing|wrong (item|order|food|dish)|got the wrong|not what i ordered|less (quantity|food)|quantity (was )?less|cold food|food (was )?cold|bad (food|quality|taste)|quality|spoilt|undercooked|not fresh|items? (were |was )?missing|didn'?t get (my|the) (order|food|items?)|never got (my|the) (order|food))\b/,
      /తక్కువ|సరిగా లేదు/,
      /कम (था|दिया)|गलत (ऑर्डर|खाना)/
    ),
    answer:
      "Sorry about this. Open the order and tap Report a problem with this order, then choose what went wrong; the shop and VyapaarMate support both see it, and you get a reply within 24 hours. If you paid by UPI and the shop agrees, it returns the money to the same UPI ID",
    offer: "order"
  },
  {
    id: "c-shop-closed",
    for: ["customer"],
    title: "The shop was closed",
    test: any(/\b(shop|store|restaurant|salon|clinic) (was |is )?(closed|shut|not open)\b/, /\b(it )?(was|is) (shut|closed)\b/, /\b(closed|shut) when i (came|went|reached)\b/, /\bnot accepting\b/),
    answer:
      "A shop that is closed or has paused orders can't take new ones; its page says when it opens. If you had already paid and the shop was closed when you got there, open the order and tap Report a problem with this order, and choose The shop was closed",
    offer: "order"
  },
  {
    id: "c-cancel-booking",
    for: ["customer"],
    title: "Change or cancel a booking",
    test: all(BOOKING, any(CANCEL, /\b(change|reschedule|move|shift|postpone|prepone|(another|different|other) (slot|time|day|date))\b/, /మార్చ/, /बदल/, /\b(badal|marchu)\b/)),
    answer:
      "Open the booking from your orders, or from the reminder message, and tap Change time to pick a free slot, or Cancel booking. Bookings can be cancelled free until two hours before; clinic appointments any time. The shop's front desk sees the change at once",
    href: "/help/change-a-booking",
    link: "Change or cancel a booking"
  },
  {
    id: "c-cancel-order",
    for: ["customer"],
    title: "Cancel an order",
    test: CANCEL,
    answer:
      "You can cancel free from the order's page until the shop accepts it. After that, an order you haven't paid for can still be cancelled there, counted as a late cancel; a paid order is changed by calling the shop from the order page. If you had paid, the whole amount comes back, the ₹5 handling fee too",
    href: "/help/cancel-an-order",
    link: "Cancel an order"
  },
  {
    id: "c-queue",
    for: ["customer"],
    title: "Clinic queue",
    test: any(/\b(queue|my turn|how many (people|patients) (are )?(ahead|before)|(people|patients) (ahead|before me)|ahead of me|before me|doctor)\b/, /క్యూ|వంతు/, /लाइन में|मेरी बारी/, /\b(meri baari|naa vantu)\b/),
    answer:
      "After you join today's queue, the page shows your token and how many people are ahead of you. It moves live as the doctor sees patients, so you can wait at home and come when it's close. If you miss your turn, the reception can put you back in the queue",
    href: "/help/clinic-queue",
    link: "Your place in the clinic queue"
  },
  {
    id: "c-ready",
    for: ["customer"],
    title: "When the order will be ready",
    test: any(/\b(when (will|is) (my )?(order|food) (be )?ready|how long|how much time|ready time|eta|taking (so )?long|late|delayed?|still not ready|not ready yet)\b/, /ఎప్పుడు రెడీ|ఎంత సేపు/, /कब तैयार|कितना टाइम|कितनी देर/, /\b(kab tak|kitna time|kitni der|entha sepu)\b/),
    answer:
      "When the shop accepts your order it shows a time, like about 12 min, and the order page updates live. You also get one WhatsApp message when it's ready, if you asked for updates. If it is much later than the time shown, tap Call shop on the order page",
    href: "/help/ready-time",
    link: "When will my order be ready?"
  },
  {
    id: "c-token",
    for: ["customer"],
    title: "Token number",
    test: any(/\b(token|order number)\b/, /#\d+/, /టోకెన్/, /टोकन/),
    answer:
      "Every order gets a token, like #142. The counter calls it when your order is ready, and it is on your WhatsApp update and your receipt. Tokens start again from 1 each day at each shop",
    href: "/help/token-number",
    link: "What the token number is for"
  },
  {
    id: "c-counter-cash",
    for: ["customer"],
    title: "Paying at the counter",
    test: any(/\b(pay at (the )?counter|cash|pay later|cod|cash on delivery)\b/, /క్యాష్|నగదు/, /नकद|कैश/),
    answer:
      "Paying at the counter needs a verified phone number. If two orders you were to pay for at the counter are not collected within 90 days, you pay by UPI when ordering for a while, at every shop. If you did collect one of them, open it and tap I collected it, and we check it with the shop"
  },
  {
    id: "c-receipt",
    for: ["customer"],
    title: "Receipt or bill",
    test: any(/\b(receipt|bill|invoice|gst bill)\b/, /బిల్/, /बिल|रसीद/),
    answer: "Open the order and tap Receipt. Shops that charge GST show it as a tax invoice with their GSTIN",
  },
  {
    id: "c-call-shop",
    for: ["customer"],
    title: "Contact the shop",
    test: any(/\b(shop'?s? (phone|number|contact)|call the shop|contact (the )?shop|talk to the shop|shop number)\b/),
    answer: "Open the order and tap Call shop. The shop's phone number is also on its page"
  },
  {
    id: "c-handling-fee",
    for: ["customer"],
    title: "Handling fee",
    test: any(/\b(handling fee|platform fee|extra ₹ ?5|₹ ?5|rs\.? ?5|5 rupees|why extra|extra charge)\b/),
    answer:
      "Orders and bookings placed through VyapaarMate carry a ₹5 handling fee, shown on your bill. If a paid order is cancelled, it comes back with the rest of the money"
  },
  {
    id: "c-allergy",
    for: ["customer"],
    title: "Food marks and allergies",
    test: any(/\b(allerg(y|ies|ic)|veg|vegetarian|non[- ]?veg|egg|eggless|egg-free|jain|vegan|nuts?|gluten)\b/, /శాకాహార|గుడ్డు/, /शाकाहारी|अंडा/),
    answer:
      "Shops mark each food item with the green veg mark or the red non-veg mark, with egg counted as non-veg, and are responsible for the marks being right. If you have an allergy or follow a diet, ask the shop before you order: tap Call shop on its page"
  },
  {
    id: "c-sign-in-code",
    for: ["customer", "owner"],
    title: "Sign-in code",
    test: any(/\b(otp|sign[- ]?in code|login code|verification code|code (not|never|didn'?t)|didn'?t get (the|a|my) code|no code|sms)\b/, /ఓటీపీ/, /ओटीपी/),
    answer:
      "Check the number is your 10-digit mobile number, wait 30 seconds and tap Send again. Make sure SMS from businesses isn't blocked on your phone. Still nothing? Sign in with your email instead, if you added one. We never ask for your code on a call or a message, so don't share it with anyone",
    href: "/help/sign-in-code",
    link: "I didn't get the sign-in code"
  },
  {
    id: "c-change-number",
    for: ["customer"],
    title: "Change phone number or email",
    test: any(/\b(change|update|new|edit) (my )?(phone|mobile|number|email|name)\b/, /\b(phone|mobile) number (change|update)\b/),
    answer:
      "To change your phone number, sign in with the new number. Your name and email are in Account: tap the pencil next to your name",
    offer: "account"
  },
  {
    id: "c-language",
    for: ["customer"],
    title: "Change the language",
    test: any(/\b(language|bhasha)\b/, /\b(in|to|into) (telugu|kannada|hindi|english)\b/, /\b(telugu|kannada|hindi|english) (lo|mein|me|la)\b/, /భాష/, /भाषा/),
    answer: "Open Account, then Settings, and choose English, Telugu, Kannada or Hindi"
  },
  {
    id: "c-stop-messages",
    for: ["customer"],
    title: "Stop WhatsApp messages",
    test: any(/\b(stop|unsubscribe|block|too many|spam|don'?t want|turn off)\b.*\b(messages?|whatsapp|offers?|sms|notifications?)\b|\b(messages?|whatsapp|offers?|notifications?)\b.*\b(stop|unsubscribe|turn off)\b/),
    answer:
      "Open Account, then Privacy and consent, and turn off updates or offers for that shop; it takes effect from the next message. You can also reply STOP to any offer message",
    href: "/help/stop-messages",
    link: "Stop WhatsApp updates or offers"
  },
  {
    id: "c-rate",
    for: ["customer"],
    title: "Rate an order",
    test: any(/\b(rate|rating|review|feedback|stars?)\b/),
    answer: "Once the order is done, open it and tap Rate your order. The shop sees your stars and note"
  },
  {
    id: "c-how-to-order",
    for: ["customer"],
    title: "How to order",
    test: any(/\b(how (do|can|to) (i )?(order|book|use)|need (the|an|to install the) app|install|download the app|place an order)\b/),
    answer:
      "Open the shop's link or scan the QR at its counter, choose what you want, and pay by UPI or at the counter where the shop allows it. You don't need to install anything; the app is there if you want it"
  }
];

// ---------- business owners ----------

const OWNER: Entry[] = [
  {
    id: "o-paid-twice",
    for: ["owner"],
    title: "A customer paid twice",
    test: all(TWICE, any(PAID, /\b(charged|paid)\b/)),
    answer:
      "Both payments reached your own bank account; VyapaarMate can't see your bank. Check your bank app for both amounts, refund the extra one to the same UPI ID from your UPI app, and the customer's order shows both payments. Payments through your own Cashfree account are refunded from Cashfree",
    offer: "money"
  },
  {
    id: "o-received",
    for: ["owner"],
    title: "Confirm a UPI payment",
    test: any(/\b(mark|confirm|tap)\b.*\b(received|paid|payment)\b/, all(PAID, /\b(shows?|says?|marked) (as )?(unpaid|not paid|pending)\b/), all(PAID, any(/\b(not showing|(is|was)n'?t show(ing|n)?|doesn'?t show|didn'?t show|not shown|not visible|can'?t see (it|the payment|the money)|says? waiting|still pending|not confirmed)\b/, /\bcustomer (says|said) (they |she |he )?paid\b/)), /\bpayments to check\b/),
    answer:
      "Check the amount in your bank app or soundbox, then tap Received on the order; the customer's order then says Confirmed by shop. Not there yet? Tap Not yet. At closing, Payments to check in Money shows anything left. Payments through your own Cashfree account are confirmed automatically",
    href: "/help/mark-a-payment-received",
    link: "Mark a UPI payment as received"
  },
  {
    id: "o-refund",
    for: ["owner"],
    title: "Refund a customer",
    test: all(REFUND, any(/\b(customer|give|send|how (do|can|to) i|return)\b/, SHOP_SIDE)),
    answer:
      "Cancel the order with a reason from its page; the customer sees it at once. Send UPI money back to the same UPI ID from your UPI app, and return cash at the counter. Payments through your own Cashfree account are refunded automatically when you cancel",
    href: "/help/cancel-an-order",
    link: "Cancel an order"
  },
  {
    id: "o-money-to-bank",
    for: ["owner"],
    title: "When money reaches the bank",
    test: any(/\b(settlement|settle|payout|when (do|will) i get (my )?(money|payment)|money (reach|come to) (my )?bank|(hold|holds|holding|keep|keeps|keeping|take|takes) (my|the) money|bank transfer)\b/),
    answer:
      "Customers pay your own UPI ID, so the money goes straight to your bank in seconds. VyapaarMate never holds it and takes no percentage. Payments through your own Cashfree account settle on Cashfree's schedule"
  },
  {
    id: "o-online-pay",
    for: ["owner"],
    title: "Taking payments online",
    test: any(
      /\b(customers?|people)\b.*\bpay (me |us )?(online|by upi|through upi|on (the )?(app|phone|website|link))\b/,
      /\b(take|accept|receive|get|collect|enable|start)\b.*\b(online|upi|digital) (payments?|money)\b/,
      /\bhow (do|can|will) (customers?|people) pay\b/
    ),
    answer:
      "Customers pay by UPI from your shop page or your link, straight to your own UPI ID, and you tap Received on the order once the money shows in your bank app. Add your UPI ID in Settings, then Getting paid; to skip the Received tap, add your own Cashfree keys there. VyapaarMate takes nothing from any payment"
  },
  {
    id: "o-auto-confirm",
    for: ["owner"],
    title: "Automatic payment confirmation",
    test: any(/\b(cashfree|payment gateway|gateway|automatic(ally)?|auto[- ]?confirm|upi id|bank account|bank details|change (my )?upi)\b/),
    answer:
      "Open Settings, then Getting paid. Your UPI ID is there, and on any plan you can add your own Cashfree App ID and secret key so payments are confirmed automatically, with no Received tap. Cashfree charges its own fee on each payment; VyapaarMate takes nothing from it"
  },
  {
    id: "o-cancel-order",
    for: ["owner"],
    title: "Cancel an order",
    test: all(CANCEL, ORDER),
    answer:
      "Open the order and tap Cancel order, then choose a reason; the customer sees it at once. If they had paid by UPI, send the money back to the same UPI ID; cash is returned at the counter",
    href: "/help/cancel-an-order",
    link: "Cancel an order"
  },
  {
    id: "o-cancel-plan",
    for: ["owner"],
    title: "Cancel the plan",
    test: all(any(CANCEL, /\b(stop|end|downgrade|leave)\b/), any(/\b(plan|subscription|growth|pro|paying)\b/)),
    answer:
      "Open Settings, then Plan and billing. You can cancel any time, with no contract; the plan stays until the end of the period already paid, and part periods are not refunded. Your shop then moves to Free with all its data"
  },
  {
    id: "o-founding",
    for: ["owner"],
    title: "Founding 100 offer",
    test: any(/\b(founding|free (for )?(3|three) months|free pro|trial)\b/),
    answer: `The first ${FOUNDING.seats} businesses to register get Pro free for ${FOUNDING.months} months from the day they register, with a ₹0 invoice and no card. Staying on Pro after that costs ${rupees(FOUNDING_PRO_MONTHLY)} a month, locked for ${FOUNDING.lockMonths} months; or move to Free and keep all your data`
  },
  {
    id: "o-businesses",
    for: ["owner"],
    title: "Running more than one business",
    test: any(/\b(another|second|more|other|new|many) (business|businesses|shop|shops|branch)\b|\bhow many (business|businesses|shops)\b/),
    answer: `Open More, then Your businesses, and tap Add another business; each one is checked by our team and keeps its own orders, money and customers. Free covers ${LIMITS.free.businesses} business, Growth up to ${LIMITS.growth.businesses} and Pro up to ${LIMITS.pro.businesses}, going by the best plan among your businesses`
  },
  {
    id: "o-categories",
    for: ["owner"],
    title: "Menu categories",
    // about the categories themselves; adding an item to one is o-menu's
    test: any(/^(?!.*\b(items?|dish(es)?|products?|services?)\b).*\bcategor(y|ies)\b/, /కేటగిరీ|వర్గం/, /कैटेगरी|श्रेणी/),
    answer:
      "Open Menu and stock and tap Categories. Type a new one, or tap a common one for your kind of shop, like Staples for a kirana or Hair for a salon; rename one with the pencil, drag to change the order customers see, and remove an empty one with the bin. On Menu and stock, the chips show one category at a time, or what is sold out"
  },
  {
    id: "o-menu",
    for: ["owner"],
    title: "Change the menu",
    test: any(/\b(menu|add(ing)? (an |a |a new |new )?(items?|dish(es)?|products?|services?)|change (the )?(prices?|rates?)|item photo|photo of|category|categories|section)\b/, /^(please |pls )?(change|update|edit|set|increase|decrease|raise|lower|reduce)\b.*\b(prices?|rates?)\b.*\bto\b/, /\b(photos?|pictures?|images?)\b.*\b(items?|dish(es)?|menu|products?)\b/, /మెనూ/, /मेन्यू|मेनू/),
    answer:
      "Open Menu and stock. Tap Add to add an item with its price, photo and veg or non-veg mark, or tap an item to change it. Changes reach every customer's phone at once"
  },
  {
    id: "o-plans",
    for: ["owner"],
    title: "Plans and prices",
    test: any(/\b(plans?|subscription|pricing|prices|price list|price of (the )?(app|plan)|upgrade|growth|pro plan|how much (does|is) (vyapaarmate|the app|it cost))\b/, /ప్లాన్/, /प्लान/),
    // Read when asked: prices follow Settings.
    get answer() {
      return `Free has ${count(LIMITS.free.ordersPerMonth)} orders a month and ${count(LIMITS.free.items)} menu items. Growth is ${plan("growth")}: ${count(LIMITS.growth.ordersPerMonth)} orders a month, offers, automatic WhatsApp updates and ${LIMITS.growth.staffSeats} staff phones. Pro is ${plan("pro")}: ${count(LIMITS.pro.ordersPerMonth)} orders, reminders to regulars, ${LIMITS.pro.staffSeats} staff phones, ${LIMITS.pro.counterScreens} counter screens and ${count(LIMITS.pro.mitraQuestions)} Mitra questions. Prices are before 18% GST, and a year costs ten months. Compare and change it in Settings, then Plan and billing`;
    },
    href: "/pricing",
    link: "Plans and prices"
  },
  {
    id: "o-order-fee",
    for: ["owner"],
    title: "Fee per order and prepaid balance",
    test: any(/\b(per order|₹ ?10|rs\.? ?10|10 rupees|commission|balance|top ?up|recharge|wallet|fee)\b/),
    answer:
      "Each online order or booking that comes through VyapaarMate and is completed costs you a flat ₹10, and your customer a ₹5 handling fee on their bill. Nothing for counter bills, cancelled or not-collected orders. Both come from a small prepaid balance you top up by UPI in Plan and billing; your first ₹150 is on us"
  },
  {
    id: "o-sold-out",
    for: ["owner"],
    title: "Mark something sold out",
    test: any(/\b(sold out|out of stock|stock|hide (an )?item|not available|unavailable)\b/, /\b(finished|khatam|khatm)\b.*\b(today|now)\b/, /\b(turn|switch) off\b(?!.*\b(whatsapp|messages?|notifications?|sound|alerts?|offers?|orders)\b)/, /స్టాక్|అయిపోయ/, /स्टॉक|खत्म/),
    answer:
      "Open Menu and stock and switch the item off; it leaves the menu on every screen and every customer's phone within a second. Set a count instead, like 18 masala dosa, and it switches off by itself at zero",
    href: "/help/mark-sold-out",
    link: "Mark something sold out"
  },
  {
    id: "o-bookings",
    for: ["owner"],
    title: "Booking slots",
    test: any(/\b(slots?|staff (working )?hours|block (a )?day|bookings?|appointments?)\b/),
    answer: "Open Bookings, then Staff hours, to set who works when; customers only see free slots. Switch a day off for everyone to block it"
  },
  {
    id: "o-staff",
    for: ["owner"],
    title: "Add staff or a counter screen",
    test: any(/\b(staff|employee|worker|cashier|manager|helper|counter screen|kitchen (screen|tablet)|pin|another phone|second phone|device)\b/, /స్టాఫ్|సిబ్బంది/, /स्टाफ|कर्मचारी/),
    answer:
      `Open Staff and roles and tap Invite staff. Enter their name and mobile number, or their email if they have no number, and choose what they can do: cashier, manager or kitchen. They sign in with a code sent there. For a counter screen, open the counter page in Chrome and enter the shop PIN. Free includes ${LIMITS.free.counterScreens} counter screen and no staff phones, Growth ${LIMITS.growth.staffSeats} staff phones and Pro ${LIMITS.pro.staffSeats}, and extras can be added`,
    href: "/help/add-staff",
    link: "Add a staff phone or counter screen"
  },
  {
    id: "o-sound",
    for: ["owner"],
    title: "New orders not ringing",
    test: any(/\b(ring|ringing|sound|alert|alarm|beep|notification|notifications|not hearing|can'?t hear)\b/, /రింగ్|సౌండ్/, /रिंग|आवाज़|आवाज/),
    answer:
      "Open Settings, then Sound and alerts, and play the test sound. Keep the counter screen open with the volume up; on a phone, allow notifications for VyapaarMate. New orders also show at the top of the counter screen",
    offer: "bug"
  },
  {
    id: "o-qr",
    for: ["owner"],
    title: "QR standee and share link",
    test: any(/\b(qr|standee|scan|share (my )?(shop|link)|shop link)\b/),
    answer: "Open QR and share kit, choose the standee size and print it on thick paper. Customers scan it to open your shop page and order; you can share the same link on WhatsApp"
  },
  {
    id: "o-printer",
    for: ["owner"],
    title: "Printer and bills",
    test: any(/\b(print|printer|thermal|kot)\b/),
    answer: "Open Settings, then Printer and bills, to connect a printer and choose what each bill shows. Bills and invoices lists every bill you have made"
  },
  {
    id: "o-hours",
    for: ["owner"],
    title: "Shop hours and pausing orders",
    test: any(/\b(hours|timings?|open(ing)? time|closing time|holiday|close (the |my )?shop|closed on|weekly off|pause|stop (taking |new )?orders|taking orders|leave today)\b/),
    answer:
      "Your hours are in Settings, then Shop profile and hours. To stop new orders for a while, switch off Taking orders on the counter screen, and switch it on again when you are ready"
  },
  {
    id: "o-gst",
    for: ["owner"],
    title: "GST invoices",
    test: any(/\b(gst|gstin|tax invoice|tax|fssai|licen[cs]e)\b/),
    answer:
      "Add your GSTIN and FSSAI number, where it applies, in Settings, then Tax and licences. On every plan your bills then follow your GST settings, as tax invoices once you add a GSTIN, and Bills and invoices lists them for your accountant. For tax rates and filing, ask your accountant"
  },
  {
    id: "o-whatsapp",
    for: ["owner"],
    title: "WhatsApp messages",
    test: any(/\b(whatsapp|campaign|broadcast|send (an )?offer to)\b/),
    answer:
      "Order updates go only to customers who asked for them, and offers only to those who said yes to offers. They go from VyapaarMate's WhatsApp number in your shop's name; offers never go between 9 pm and 7 am, and a customer who replies STOP gets no more of them. Set them up in Settings, then WhatsApp; automatic updates come with Growth and Pro, and WhatsApp campaigns, reminders to your regulars, with Pro; see each campaign's delivered, read and replies on Campaigns"
  },
  {
    id: "o-offers",
    for: ["owner"],
    title: "Offers and discounts",
    test: any(/\b(offers?|discounts?|coupons?|promo)\b/),
    answer: "Open Offers and tap Add. Choose the discount, when it runs and how often one customer can use it; it shows on your shop page, the cart and the bill. Offers come with Growth and Pro"
  },
  {
    id: "o-offline",
    for: ["owner"],
    title: "When the internet drops",
    test: any(/\b(offline|internet|network|wifi|wi-fi)\b/),
    answer:
      "Your phone keeps working. Every change is saved on the phone and sent, in order, when the internet is back, so no screen drifts. Customers see a change once it has arrived"
  },
  {
    id: "o-mitra",
    for: ["owner"],
    title: "Using Mitra",
    test: any(/\b(mitra|ai|assistant|forecast|insights?)\b/),
    answer: `Open Mitra and ask about your sales, orders, items, customers, payments or busy hours, in Telugu, Hindi or English. Free includes ${LIMITS.free.mitraQuestions} questions a month for the parts a model answers; numbers from your own records are always counted exactly`
  },
  {
    id: "o-approval",
    for: ["owner"],
    title: "Shop approval",
    test: any(/\b(approv(al|ed|e)|verification|verify (my )?(shop|documents?)|documents?|under review|rejected|go live)\b/),
    answer:
      "After you join, the VyapaarMate team checks your documents and your shop's pin on the map, then approves the shop; you get a message when it is live",
    offer: "account"
  },
  {
    id: "o-customers-app",
    for: ["owner"],
    title: "Do customers need the app",
    test: any(/\b(customers?|people) (need|have) to (install|download)\b|\bdo (my )?customers need\b/),
    answer:
      "No. They open your link or scan the QR standee at your counter and order in the browser. The VyapaarMate app is there for customers who want it, never required"
  },
  {
    id: "o-language",
    for: ["owner"],
    title: "Change the language",
    test: any(/\b(language|bhasha)\b/, /\b(in|to|into) (telugu|kannada|hindi|english)\b/, /\b(telugu|kannada|hindi|english) (lo|mein|me|la)\b/, /భాష/, /भाषा/),
    answer: "Open Settings, then Language, and choose English, Telugu, Kannada or Hindi for this device"
  }
];

// ---------- both ----------

const SHARED: Entry[] = [
  {
    id: "delete-account",
    for: ["customer", "owner"],
    title: "Delete the account",
    test: any(/\b(delete|remove|close|deactivate)\b.*\b(account|profile|my data)\b/),
    answer:
      "You can delete your account from the app, or on the website without installing anything; after a code, it is deleted at once. Shops keep bills for past orders as long as tax law requires, without your login. A business closes with its owner's account, once its open orders are done",
    href: "/delete-account",
    link: "Delete your account"
  },
  {
    id: "your-data",
    for: ["customer", "owner"],
    title: "A copy of my data",
    test: any(/\b(my data|copy of (my )?data|download (my )?data|data (privacy|request)|privacy|dpdp|personal data|what (data|information) do you (have|keep|store))\b/),
    answer:
      "Ask for a summary of your data from Privacy and consent in your account, or Data and privacy in Settings for a shop, or write to our grievance officer. We reply within 30 days",
    href: "/privacy",
    link: "Privacy notice"
  },
  {
    id: "complaint",
    for: ["customer", "owner"],
    title: "Raise a complaint",
    test: any(/\b(complaint|complain|grievance|escalate)\b/, /ఫిర్యాదు/, /शिकायत/, /\b(shikayat|firyadu)\b/),
    answer:
      "Raise a complaint about an order, a shop, a payment or your data and you get a ticket number at once. We reply within 24 hours and resolve it within 15 days at most",
    href: "/complaints",
    link: "Raise a complaint",
    offer: "person"
  }
];

export const ENTRIES: Entry[] = [...CUSTOMER, ...OWNER, ...SHARED];

export const entryById = (id: string) => ENTRIES.find((e) => e.id === id);

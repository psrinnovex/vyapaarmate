/** Help centre topics and articles (W09, W10). Body blocks: a paragraph, a heading or a numbered list; **bold** marks button names. */

export type Audience = "customer" | "shop";
export type Block = { p: string } | { h: string } | { ol: string[] };

export interface Topic {
  id: string;
  title: string;
  hint: string;
  icon: "money" | "orders" | "calendar" | "user" | "store" | "shield";
  for: Audience[];
}

export interface Article {
  slug: string;
  topic: string;
  title: string;
  for: Audience[];
  words: string;
  body: Block[];
  related?: { label: string; href: string }[];
}

export const TOPICS: Topic[] = [
  { id: "payments", title: "Payments and refunds", hint: "UPI, Received, refunds, paid twice", icon: "money", for: ["customer", "shop"] },
  { id: "orders", title: "Orders and pickup", hint: "Tokens, cancelling, ready time", icon: "orders", for: ["customer", "shop"] },
  { id: "bookings", title: "Bookings and clinic queue", hint: "Change a slot, your place in the queue", icon: "calendar", for: ["customer"] },
  { id: "account", title: "Account and sign-in", hint: "Codes, email accounts, deleting", icon: "user", for: ["customer", "shop"] },
  { id: "shop", title: "Running your shop", hint: "Menu, staff, counter screen", icon: "store", for: ["shop"] },
  { id: "privacy", title: "Privacy and complaints", hint: "Your data, consent, grievance officer", icon: "shield", for: ["customer", "shop"] }
];

export const ARTICLES: Article[] = [
  {
    slug: "accept-an-order",
    topic: "payments",
    title: "I paid, but my order still says waiting",
    for: ["customer"],
    words: "upi payment pending confirmed received waiting",
    body: [
      { p: "Your UPI payment goes straight to the shop's bank account. The shop checks their bank app and taps **Received**; then your order says **Confirmed by shop**. During a rush this can take a few minutes." },
      { h: "What to do" },
      { ol: ["Don't pay again.", "Show the counter your UPI reference number from your UPI app.", "Still waiting after 15 minutes? Tap **Report a problem** on the order. You get a ticket number and a reply within 24 hours."] },
      { h: "If the money left your account but the payment failed" },
      { p: "Your bank returns it to the same account by itself, usually within a day." }
    ],
    related: [{ label: "How refunds work", href: "/refunds" }]
  },
  {
    slug: "paid-twice",
    topic: "payments",
    title: "Paid twice by mistake",
    for: ["customer"],
    words: "upi refund double payment twice money back",
    body: [
      { p: "Both payments went to the shop's own bank account, and the shop sees both next to your order." },
      { h: "What to do" },
      { ol: ["Show the counter both UPI reference numbers from your UPI app.", "The shop returns the extra payment to the same UPI ID.", "Not returned within 2 days? Tap **Report a problem** on the order, and we follow it up with the shop."] }
    ]
  },
  {
    slug: "confirmed-by-shop",
    topic: "payments",
    title: "What Confirmed by shop means",
    for: ["customer"],
    words: "confirmed by shop received payment status",
    body: [
      { p: "**Confirmed by shop** means the shop has seen your payment in their bank and tapped **Received**. On shops with automatic confirmation it appears within seconds of paying." },
      { p: "Until then your order says **Waiting for the shop**. You don't need to pay again." }
    ]
  },
  {
    slug: "mark-a-payment-received",
    topic: "payments",
    title: "Mark a UPI payment as received",
    for: ["shop"],
    words: "received upi bank match payment owner counter",
    body: [
      { p: "Each UPI payment shows up next to its order with the amount and the customer's name." },
      { ol: ["Check the amount in your bank app or soundbox.", "Tap **Received** on the order.", "The customer's order now says **Confirmed by shop**."] },
      { p: "On any plan, payments through your own Cashfree account are confirmed automatically, with no Received tap." }
    ]
  },
  {
    slug: "cancel-an-order",
    topic: "orders",
    title: "Cancel an order",
    for: ["customer", "shop"],
    words: "cancel order refund mistake",
    body: [
      { p: "Customers can cancel from the order page until the shop accepts it. After that, ask the counter: the shop can cancel with a reason, and you see it at once." },
      { p: "If you had already paid by UPI, the shop returns the money to the same UPI ID. Cash is returned at the counter." }
    ]
  },
  {
    slug: "token-number",
    topic: "orders",
    title: "What the token number is for",
    for: ["customer"],
    words: "token number pickup counter order number",
    body: [
      { p: "Every order gets a token, like **#142**. The counter calls it when your order is ready, and it is on your WhatsApp update and your receipt." },
      { p: "Tokens start again from 1 each day at each shop." }
    ]
  },
  {
    slug: "ready-time",
    topic: "orders",
    title: "When will my order be ready?",
    for: ["customer"],
    words: "ready time minutes wait pickup when",
    body: [
      { p: "When the shop accepts your order it shows a time, like **about 12 min**. The order page updates live, and you get one WhatsApp message when it's ready, if you asked for updates." }
    ]
  },
  {
    slug: "change-a-booking",
    topic: "bookings",
    title: "Change or cancel a booking",
    for: ["customer"],
    words: "booking slot change cancel salon reschedule appointment",
    body: [
      { ol: ["Open the booking from **My orders**, or from the reminder message.", "Tap **Change time** and pick a free slot, or **Cancel booking**.", "The shop's front desk sees the change at once."] },
      { p: "Some shops don't allow changes in the last hour before a booking; the booking page says so." }
    ]
  },
  {
    slug: "clinic-queue",
    topic: "bookings",
    title: "Your place in the clinic queue",
    for: ["customer"],
    words: "clinic queue token doctor turn ahead wait",
    body: [
      { p: "After you join today's queue, the page shows your token and how many people are ahead of you. It moves live as the doctor sees patients, so you can wait at home and come when it's close." },
      { p: "If you miss your turn, the reception can put you back in the queue." }
    ]
  },
  {
    slug: "sign-in-code",
    topic: "account",
    title: "I didn't get the sign-in code",
    for: ["customer", "shop"],
    words: "otp code sms sign in login not received",
    body: [
      { ol: ["Check the number: it must be your 10-digit mobile number.", "Wait 30 seconds, then tap **Send again**.", "Still nothing? Sign in with your email instead, if you added one."] },
      { p: "We never ask for your code on a call or a message. Don't share it with anyone." }
    ]
  },
  {
    slug: "delete-your-account",
    topic: "account",
    title: "Delete your account",
    for: ["customer", "shop"],
    words: "delete account remove data close",
    body: [
      { p: "You can delete your account from the app, or on the website without installing anything. After a code to your number or email, it is deleted at once on every device." },
      { p: "Shops keep bills for your past orders as long as tax law requires, without your login." },
      { p: "A business owner's businesses close with the account: they leave the apps and website, and the plan and UPI AutoPay stop. Finish or cancel open orders first. Bills and GST invoices stay as tax law requires." }
    ],
    related: [{ label: "Delete your account now", href: "/delete-account" }]
  },
  {
    slug: "mark-sold-out",
    topic: "shop",
    title: "Mark something sold out",
    for: ["shop"],
    words: "sold out stock menu item available switch",
    body: [
      { p: "Open **Menu and stock** and switch the item off. It leaves the menu on every screen and every customer's phone within a second." },
      { p: "Set a count instead, like 18 masala dosa, and it switches off by itself at zero. If your phone is offline, the change waits on the phone and is sent when the internet is back." }
    ],
    related: [{ label: "Try it in the sync lab", href: "/sync-lab" }]
  },
  {
    slug: "add-staff",
    topic: "shop",
    title: "Add a staff phone or counter screen",
    for: ["shop"],
    words: "staff phone email invite counter screen kitchen tablet pin device add",
    body: [
      { ol: ["Open **Staff and roles** and tap **Invite staff**.", "Enter their name and mobile number, or their email if they have no number, and choose what they can do. They sign in with a code sent there.", "For a counter screen, open the counter page in Chrome and enter the shop PIN."] },
      { p: "Free includes one counter screen; Growth and Pro include more, and extras can be added." }
    ]
  },
  {
    slug: "stop-messages",
    topic: "privacy",
    title: "Stop WhatsApp updates or offers from a shop",
    for: ["customer"],
    words: "whatsapp stop offers updates consent unsubscribe messages",
    body: [
      { p: "Open **Privacy and consent** in your account and turn off updates or offers for that shop. It takes effect from the next message." },
      { p: "You can also reply STOP to any offer message." }
    ]
  },
  {
    slug: "your-data",
    topic: "privacy",
    title: "Get a copy of your data",
    for: ["customer", "shop"],
    words: "data copy download privacy rights dpdp",
    body: [
      { p: "Ask for a summary of your data from **Privacy and consent**, or write to our grievance officer. We reply within 30 days." }
    ],
    related: [{ label: "Privacy notice", href: "/privacy" }]
  },
  {
    slug: "raise-a-complaint",
    topic: "privacy",
    title: "Raise a complaint",
    for: ["customer", "shop"],
    words: "complaint grievance ticket problem officer",
    body: [
      { p: "Raise a complaint about an order, a shop, a payment or your data and you get a ticket number at once. We reply within 24 hours and resolve within 15 days at most." }
    ],
    related: [{ label: "Raise a complaint", href: "/complaints" }]
  }
];

export function topicById(id: string) {
  return TOPICS.find((t) => t.id === id);
}

export function articleBySlug(slug: string) {
  return ARTICLES.find((a) => a.slug === slug);
}

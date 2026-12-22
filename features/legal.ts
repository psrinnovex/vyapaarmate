/**
 * The legal pages' words, shared by the website (screens/site W14 privacy, W15 terms, W16 seller
 * agreement, W17 refunds) and the phone apps (in-app legal pages), so the two never say different
 * things. Written against Indian law as it stands on the date in COMPANY.legalUpdated: the Digital
 * Personal Data Protection Act, 2023 and its Rules, 2025; the Information Technology Act, 2000 and the
 * Intermediary Guidelines Rules, 2021; the Consumer Protection Act, 2019 and its E-Commerce Rules, 2020;
 * GST law; and the food safety rules on veg and non-veg marks. Change them with a lawyer, and update
 * COMPANY.legalUpdated with the text. Company facts come from features/company.ts; a fact that is not
 * set is left out.
 */
import { FOUNDING, FOUNDING_PRO_MONTHLY } from "./billing/plans";
import { PRE_MONTHS } from "./launch";
import { COMPANY, courtsSentence, grievanceLine, writeTo } from "./company";

export type LegalDoc = "privacy" | "terms" | "seller" | "refunds";

export interface LegalSection {
  /** The anchor on the website (#s4). */
  id: string;
  heading: string;
  paras: string[];
  list?: string[];
  after?: string[];
}

export interface LegalText {
  title: string;
  lead: string;
  sections: LegalSection[];
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const sections = (list: Omit<LegalSection, "id">[]): LegalSection[] => list.map((s, i) => ({ id: `s${i}`, ...s }));

/** "write to privacy@… " or the complaints page, for whoever is set. */
const contact = () => (writeTo() ? `write to ${writeTo()}` : "use the complaints page");
const officer = () => (grievanceLine() ? `Our grievance officer is ${grievanceLine()}.` : "Reach our grievance officer through the complaints page.");

/** The company's facts that are set, as label and value rows (terms, complaints). */
export function companyFacts(): [string, string][] {
  const rows: [string, string | null][] = [
    ["Company", COMPANY.legalName],
    ["CIN", COMPANY.cin],
    ["GSTIN", COMPANY.gstin],
    ["Registered office", COMPANY.office],
    ["Email", COMPANY.email],
    ["Phone", COMPANY.phone],
    ["Grievance officer", grievanceLine()],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null);
}

/** Every complaint gets a ticket number at once and an answer within these times. */
export const COMPLAINT_TIMES = "You get a ticket number at once. We reply within 24 hours and resolve the complaint within 15 days at most";

export function legalText(doc: LegalDoc): LegalText {
  switch (doc) {
    case "privacy":
      return {
        title: "Privacy notice",
        lead: "What VyapaarMate keeps about you, why, who sees it, and how to use your rights under the Digital Personal Data Protection Act, 2023.",
        sections: sections([
          {
            heading: "Who we are",
            paras: [
              `VyapaarMate is run by ${COMPANY.legalName}, a company registered in India${COMPANY.cin ? ` (CIN ${COMPANY.cin})` : ""}${COMPANY.office ? `, with its registered office at ${COMPANY.office}` : ""}. For your VyapaarMate account we are the data fiduciary under the Digital Personal Data Protection Act, 2023.`,
              `Questions about your data: ${contact()}. ${officer()}`,
            ],
          },
          {
            heading: "What we collect",
            paras: ["Only what VyapaarMate needs to work:"],
            list: [
              "Your name and mobile number, and your email if you give it",
              "Your orders, bookings, bills and whether they are paid, from the shops you use",
              "Delivery addresses and notes you give a shop with an order",
              "Your consent choices for each shop, and when you made them",
              "Your approximate place, rounded to about 1 km, only when you allow it, to show shops that serve where you are",
              "Device and sign-in details, such as the app version, sign-in times and a device key, to keep your account safe",
              "What you write to support or to Mitra, our assistant",
              "If you pre-register before we open: your name, mobile number, area and PIN code, your email if you give it, your business's name and kind if you have one, your language, how you found the page (such as our poster), and when you agreed",
              "For business owners: the business details you give us, such as legal name, PAN, GSTIN, FSSAI number, address, map pin, UPI ID and documents for checking the business",
            ],
            after: ["We never ask for your UPI PIN, card number or bank password. We do not ask for health details: please do not type them into order or booking notes."],
          },
          {
            heading: "Why we use it",
            paras: ["For these purposes and no others:"],
            list: [
              "To tell you when VyapaarMate opens in your area and help your business get ready, by call, SMS, WhatsApp or email, if you pre-registered",
              "To make your account and sign you in with one-time codes",
              "To send your order or booking to the shop, show its progress and keep your bills",
              "To send updates about your orders and bookings by WhatsApp, email or app notification, as you chose",
              "To send a shop's offers, only if you said yes to that shop",
              "To answer complaints and support questions",
              "To prevent fraud and misuse, such as fake orders",
              "To meet legal duties, such as keeping tax records and answering lawful requests from authorities",
            ],
            after: ["We do not sell your personal data."],
          },
          {
            heading: "The basis we rely on",
            paras: [
              "We process your data with your consent, which you give when you pre-register, make an account, place an order or turn on updates, and for the legitimate uses the Act allows, such as keeping the bills tax law requires and complying with the law or a court order. Where we rely on consent you can withdraw it at any time.",
            ],
          },
          {
            heading: "Shops and us",
            paras: [
              "When you order from or book with a shop, that shop decides what it needs to serve you and is the data fiduciary for that order; we process it on the shop's behalf under our Seller agreement. A shop sees your name, number, the orders you placed with it and the choices you made for it, never your orders with other shops.",
            ],
          },
          {
            heading: "Who else sees it",
            paras: ["We share only what each task needs, with:"],
            list: [
              "The shop you order from or book with",
              "Companies that run parts of VyapaarMate for us under contract: hosting and database, file storage, email delivery, WhatsApp messages through Meta, app notifications through Expo, Google and Apple, and address search",
              "The payment company a shop uses for its own online payments, such as Cashfree, to process your payment",
              "The AI service that writes Mitra's answers for a business: it gets that business's own figures and the question asked, with customers' names replaced by tags and phone numbers, emails and UPI IDs removed, and may not keep them or learn from them",
              "Government authorities, courts and regulators, only when the law requires it",
            ],
            after: [
              "These companies may use your data only to do their work for us. Our database and servers are in India, in Mumbai. Some of these companies, such as email, notification and AI services, may process limited data outside India; we use them only where the law allows that transfer.",
            ],
          },
          {
            heading: "How long we keep it",
            paras: ["Only as long as the purpose needs it, then we erase it, unless the law requires us to keep it:"],
            list: [
              `Pre-registrations: until you ask us to remove yours, and ${PRE_MONTHS} months at most`,
              "Your account: until you delete it",
              "Bills and payment records: as long as tax law requires the shop and us to keep them, which can be up to eight years, even after you delete your account",
              "Sign-in codes: one day",
              "Questions to Mitra: not kept; we keep only which account asked and when, for 62 days, to count a plan's questions",
              "Signed-out and expired sessions: removed every day",
            ],
          },
          {
            heading: "Keeping it safe",
            paras: [
              "We encrypt data in transit, keep secret keys sealed, check our systems for weaknesses, and let only the people who need it in our team see personal data. If a breach affects your data, we tell you and the Data Protection Board of India as the law requires, with what happened and what you can do.",
            ],
          },
          {
            heading: "Your rights",
            paras: ["Under the Act you can:"],
            list: [
              "Get a summary of the data we hold about you, what we do with it and who we shared it with",
              "Have it corrected, completed or updated",
              "Have it erased, by deleting your account; bills stay with shops as tax law requires",
              "Withdraw your consent, as easily as you gave it",
              "Nominate someone to use these rights for you if you die or cannot act",
              "Have a grievance heard",
            ],
            after: [`Use Privacy and consent or Delete account in the app, or ${contact()}. We answer within 30 days, and always within the 90 days the rules allow.`],
          },
          {
            heading: "Withdrawing consent",
            paras: [
              "Turn off updates or offers for any shop in Privacy and consent; it takes effect from the next message. Withdrawing does not undo what was lawfully done before it. If you withdraw the consent your account needs to work, you can delete the account.",
            ],
          },
          {
            heading: "Children",
            paras: ["VyapaarMate is for people aged 18 and over. We do not knowingly make accounts for children; if you think a child has made one, tell us and we delete it."],
          },
          {
            heading: "Cookies and visit measurement",
            paras: [
              "The website keeps only what it needs to work, such as keeping you signed in. Measuring visits and page speed runs only if you turn it on in Cookie choices, and you can turn it off there at any time.",
            ],
          },
          {
            heading: "Complaints",
            paras: [
              `${officer()} ${COMPLAINT_TIMES}. If you are not satisfied with our answer, you can complain to the Data Protection Board of India.`,
            ],
          },
          {
            heading: "Changes to this notice",
            paras: [
              "If we change what we collect or why, we update this page and its date, and tell you in the app before the change applies to you. Where a change needs your consent, we ask for it again.",
            ],
          },
        ]),
      };

    case "terms":
      return {
        title: "Terms of service",
        lead: "The agreement between you and PSHR INNOVEX for using VyapaarMate to order, book and pay at local shops.",
        sections: sections([
          {
            heading: "Who these terms are with",
            paras: [
              `These terms are an agreement between you and ${COMPANY.legalName} (we, us), a company registered in India, which runs the VyapaarMate website and apps. By making an account or placing an order you accept them, with our Privacy notice and Refunds page. Businesses that use VyapaarMate also accept our Seller agreement.`,
            ],
          },
          {
            heading: "What VyapaarMate is",
            paras: [
              "VyapaarMate is software that helps you find shops near you, order or book, and pay them. Each shop is an independent business: it sells to you directly, sets its own prices, makes and hands over what you order, and gives you its bill. We do not hold your money.",
              "Shops appear in VyapaarMate search when their delivery or service area covers your approximate place; a shop's own link and QR code open it from anywhere. Each shop page shows the business's name, address, phone number, and its GSTIN and FSSAI number where they apply.",
            ],
          },
          {
            heading: "Your account",
            paras: [
              "You must be 18 or older, and give your own true name and mobile number. Keep your phone and sign-in codes to yourself; you are responsible for what is done with your account. Tell us at once if you think someone else is using it.",
            ],
          },
          {
            heading: "Pre-registration",
            paras: [
              "Before VyapaarMate opens in your area, you can pre-register on our website, free. It asks us to tell you when we open. It is not an account, an order or a contract to use VyapaarMate, and it does not fix an opening date, a plan's price or a place in an offer such as the Founding shops: those start only when you register, and we accept your business if you have one.",
              `You must be 18 or older, give your own name and number, and pre-register a business only when you may act for it. We may turn down or remove entries that are false or sent in bulk. To take your name off at any time, ${contact()}.`,
            ],
          },
          {
            heading: "Orders, prices and fees",
            paras: [
              "Prices, items, taxes and availability are set by each shop and shown before you order. Each order or booking you make through VyapaarMate carries a handling fee of ₹5 for VyapaarMate, shown before you order and on your bill; the shop collects it with your order, and it is not charged if the order is cancelled or refunded. Nothing else is added after you see the total.",
            ],
          },
          {
            heading: "Paying",
            paras: [
              "You pay the shop by UPI to its own account, through the shop's own online payment account, or at the counter. VyapaarMate never asks for your UPI PIN or card details. Paying at the counter needs a verified phone number. If two orders you were to pay for at the counter are not collected within 90 days, you pay by UPI when ordering for a while, at every shop; you can always tell us you did collect one. Clinics never hold a missed appointment against you.",
            ],
          },
          {
            heading: "Cancellations and refunds",
            paras: [
              "You can cancel an order free until the shop accepts it. After that, an order you haven't paid for can still be cancelled from its page; it counts as a late cancel, and two count as one missed order. Paid orders are changed by calling the shop. Bookings can be cancelled free until two hours before; clinic appointments at any time. Our Refunds page says how money comes back.",
            ],
          },
          {
            heading: "Food marks and allergies",
            paras: [
              "Shops mark each food item with the green veg mark or the red non-veg mark, with egg counted as non-veg, and are responsible for the marks and descriptions being right. If you have an allergy or follow a diet, ask the shop before you order.",
            ],
          },
          {
            heading: "Rules for using VyapaarMate",
            paras: ["You must not use VyapaarMate to host, show, upload, change, publish, send, store or share anything that:"],
            list: [
              "belongs to another person and you have no right to",
              "is obscene, pornographic, paedophilic, invasive of another person's privacy including bodily privacy, insulting or harassing on the basis of gender, racially or ethnically objectionable, relating to or encouraging money laundering or gambling, or against any law",
              "is harmful to children",
              "infringes any patent, trademark, copyright or other proprietary right",
              "deceives or misleads about where a message came from, or knowingly shares information that is false, untrue or misleading",
              "impersonates another person",
              "threatens the unity, integrity, defence, security or sovereignty of India, friendly relations with foreign states or public order, incites any offence, prevents the investigation of any offence, or insults another nation",
              "contains a software virus or other code meant to interrupt, destroy or limit any computer resource",
              "violates any law in force",
            ],
            after: [
              "You must also not place fake orders, misuse offers, copy VyapaarMate's data in bulk, or try to get into accounts or systems that are not yours.",
              "If you break these rules, we may remove what you shared, limit or close your account, and report it to the authorities where the law requires. We remind everyone of these rules at least once a year.",
            ],
          },
          {
            heading: "What you share",
            paras: [
              "Reviews, photos and messages you share must be your own and true. You let us show them in VyapaarMate while they are up. We remove what breaks these terms when we learn of it, and act on court orders and government notices within the time the law sets.",
            ],
          },
          {
            heading: "Our responsibility",
            paras: [
              "We work to keep VyapaarMate running and correct, but it can sometimes be unavailable, for example during maintenance or when networks we rely on fail. Shops are responsible for what they sell and the services they give; we help you raise a complaint and follow it up.",
              "To the extent the law allows, we are not liable for indirect or consequential loss, and our total liability to you for all claims about VyapaarMate is limited to the fees you paid VyapaarMate in the 12 months before the claim. Nothing in these terms limits liability that the law does not allow to be limited, including for fraud, or takes away your rights as a consumer.",
            ],
          },
          {
            heading: "Your responsibility",
            paras: ["If you misuse VyapaarMate or break these terms and someone makes a claim against us because of it, you are responsible for the loss that causes, to the extent the law allows."],
          },
          {
            heading: "Ending your account",
            paras: [
              "Delete your account any time from the app or the website. We may suspend or close an account that breaks these terms or the law; we tell you why unless the law stops us, and you can ask us to look again through the complaints page.",
            ],
          },
          {
            heading: "Changes to these terms",
            paras: [
              "We may change these terms when VyapaarMate or the law changes. The date of the latest version is shown above, and we tell you in the app at least 15 days before a change that affects you takes effect, unless the law needs it sooner. If you do not agree, you can delete your account before then.",
            ],
          },
          {
            heading: "Complaints and grievance officer",
            paras: [
              `${officer()} They handle complaints about VyapaarMate, what is shared on it and these terms, and are also our nodal contact under the Consumer Protection (E-Commerce) Rules, 2020. ${COMPLAINT_TIMES}. Content showing a person's private area or nudity, or impersonating them, is removed within 24 hours of their complaint.`,
              "You can also contact the National Consumer Helpline on 1915 or at consumerhelpline.gov.in.",
            ],
          },
          {
            heading: "Law and disputes",
            paras: [
              `Indian law applies. Tell us first through the complaints page, so we can try to put it right. ${courtsSentence()} This does not stop you from going to a consumer commission under the Consumer Protection Act, 2019.`,
            ],
          },
          {
            heading: "About us",
            paras: ["The company that runs VyapaarMate:"],
            list: companyFacts().map(([k, v]) => `${k}: ${v}`),
          },
        ]),
      };

    case "seller":
      return {
        title: "Seller agreement",
        lead: "The agreement between your business and PSHR INNOVEX for using VyapaarMate, including the data processing terms.",
        sections: sections([
          {
            heading: "Who this agreement is with",
            paras: [
              `This agreement is between the business that registers on VyapaarMate (you) and ${COMPANY.legalName} (we). You accept it when you register, and the person who registers confirms they may act for the business. Our Terms of service also apply.`,
            ],
          },
          {
            heading: "What we provide",
            paras: [
              "Your shop page and link, the business app and counter screen, order, booking and billing tools, and WhatsApp updates on paid plans. We provide software: we do not buy or sell what you sell, take your customers' money, or deliver orders.",
              "Mitra, the assistant, answers from your own shop's records. Answers its AI writes can be wrong, and forecasts and suggestions are not promises, so check the figures that matter before you rely on them.",
            ],
          },
          {
            heading: "What you agree to",
            paras: ["You are the seller, so you are responsible for what you sell or provide, its quality and safety, your prices, delivery and refunds. You agree to:"],
            list: [
              "Keep the licences your business needs valid and shown: an FSSAI licence or registration for food, medical registration for clinics, and any shop or trade licence your city requires",
              "Put every menu item in a category, and mark every food item correctly as veg or non-veg, with egg counted as non-veg",
              "Check every mark yourself: VyapaarMate suggests one from the item's name to save time, but the mark you save is yours",
              "Give the allergen, calorie and other details the Food Safety and Standards (Labelling and Display) Regulations, 2020 require of your business",
              "For packaged goods, show what the Legal Metrology (Packaged Commodities) Rules, 2011 require, including the maximum retail price and, for imported goods, the country of origin",
              "Show true prices, including taxes, and give customers the bill or invoice the law requires",
              "Confirm payments honestly, and refund customers as our Refunds page describes",
              "Use your customers' data only to serve them, and send offers only to those who agreed",
            ],
          },
          {
            heading: "GST and bills",
            paras: [
              "You are responsible for your own GST: registering when the law requires, setting the right GST type in Tax and licences, and filing your returns. VyapaarMate makes your bills from what you set: a tax invoice with CGST and SGST when you are registered and charge GST, a bill of supply under the composition scheme, and a plain bill with no GST when you are not registered. Each bill is numbered in one series per financial year, and a refunded bill gets a credit note.",
              "Check your bills with your accountant; we do not file returns for you. Where the law makes VyapaarMate collect or pay tax on a sale made through it, we will do so and tell you before it changes your bills.",
            ],
          },
          {
            heading: "Plans and fees",
            paras: [
              "Plans: Free, or a paid plan billed monthly or yearly plus 18% GST, renewed by a fresh UPI payment each period or by UPI AutoPay if you set it up. AutoPay tells you at least 24 hours before each charge. Cancel any time: your plan stays until the end of the period you paid for, and part periods are not refunded. You get a GST tax invoice for every payment.",
              "Orders: 0% commission. For each order or booking a customer makes through VyapaarMate that is completed (handed over, served or paid), a fee of ₹10 to you and a handling fee of ₹5 to the customer, shown on the customer's bill and collected by you with the order; both come out of your prepaid VyapaarMate balance, GST included. No fee is taken for counter bills, or for cancelled, not-collected or refunded orders. When the balance cannot cover your open orders, new online orders pause until you top up; counter billing keeps working.",
              "We tell you at least 30 days before changing prices or fees. Third-party costs, like WhatsApp messages, are shown before you use them.",
            ],
          },
          {
            heading: "Founding 100 offer",
            paras: [
              `The first ${FOUNDING.seats} businesses to register in our launch regions (${FOUNDING.regions.bengaluru} in Bengaluru, ${FOUNDING.regions["andhra-pradesh"]} in Andhra Pradesh) get the Pro plan free for ${FOUNDING.months} calendar months from the day they register, and use it once we approve them. After those places are taken, businesses pay for a plan. No card or payment details are taken, and nothing is charged automatically. You get an invoice for ₹0 that shows the Pro price for the ${FOUNDING.months} months and the same amount taken off.`,
              `We remind you 30, 15 and 3 days before the free months end. Then you move to Free with all your data, unless you choose to pay for a plan; Founding businesses that stay on Pro pay ${rupees(FOUNDING_PRO_MONTHLY)} a month plus GST, locked for ${FOUNDING.lockMonths} months. We may end the offer for new businesses at any time; places already given are kept.`,
            ],
          },
          {
            heading: "Your customers' data",
            paras: [
              "For your customers' orders and contact details you are the data fiduciary, and we are your data processor, under the Digital Personal Data Protection Act, 2023. We:",
            ],
            list: [
              "Process it only to run VyapaarMate for you as this agreement describes, and never sell it",
              "Keep it secure with reasonable security safeguards, and let only the people in our team who need it see it",
              "Use other processors, such as hosting, storage, messaging and the AI service behind Mitra, only under contracts that hold them to the same duties",
              "Tell you without delay about a personal data breach that affects your customers, with what we know, so you can tell them and the Data Protection Board of India",
              "Help you answer customers' requests to see, correct or erase their data",
              "Erase it when you close your business account, except bills and records the law requires to be kept",
            ],
            after: ["You must have a lawful reason for the data you collect, give customers any notice the law requires, and respect their choices about updates and offers."],
          },
          {
            heading: "Listing rules",
            paras: [
              "No misleading claims, no items you can't legally sell, no other business's photos. Your pin must be where your shop is. Customers find your shop in VyapaarMate search only within the reach you choose, up to 15 km from your pin; your own link and QR work from anywhere. We check the pin before listing, and moving it more than 3 km goes through our team. Changes to your name, legal name, address, phone, UPI ID, GSTIN or FSSAI number are checked by our team before customers see them.",
            ],
          },
          {
            heading: "Your content",
            paras: ["You keep your rights in your shop name, logo, photos and menu, and let us show them in VyapaarMate and in links to your shop while you use it. You must have the right to everything you upload."],
          },
          {
            heading: "Suspension",
            paras: [
              "We may pause ordering if a licence expires or after repeated complaints, with notice and a reason. We may pause it at once where the law requires, where a licence is suspended or cancelled, or where customers' safety or money is at risk, and we tell you why as soon as we can.",
            ],
          },
          {
            heading: "Our responsibility",
            paras: [
              "We work to keep VyapaarMate available and correct, but we do not promise it will never fail. To the extent the law allows, we are not liable for indirect or consequential loss or lost profit, and our total liability to you for all claims in any 12 months is limited to the plan and order fees you paid us in those 12 months. This does not limit liability for fraud, or any liability the law does not allow to be limited.",
            ],
          },
          {
            heading: "Your responsibility",
            paras: [
              "You are responsible for, and will make good, the losses we suffer from claims by customers, authorities or others about what you sell, your prices, licences, taxes and food marks, what you upload, or your breach of this agreement or the law.",
            ],
          },
          {
            heading: "Ending",
            paras: [
              "Cancel your plan any time, and close your business account through support. We may end this agreement with 30 days' notice, or at once for a serious or repeated breach. Download your bills before you leave; we keep bills and tax records only as long as the law requires.",
            ],
          },
          {
            heading: "Changes and disputes",
            paras: [
              `We tell you at least 30 days before a change to this agreement that affects you, unless the law needs it sooner; if you do not agree, you can close your account before then. Indian law applies. We first try to settle any dispute by talking. ${courtsSentence()}`,
            ],
          },
        ]),
      };

    case "refunds":
      return {
        title: "Refunds and cancellations",
        lead: "Who refunds you, how, and how long it usually takes.",
        sections: sections([
          { heading: "Who refunds", paras: ["The shop, because your money went straight to the shop. We tell you on WhatsApp and in the app when a refund is made."] },
          {
            heading: "When you can cancel",
            paras: [
              "Orders: free until the shop accepts; unpaid orders can still be cancelled after that, counted as a late cancel. Bookings: free until two hours before. Clinics: any time. When a paid order is cancelled, the whole amount comes back, the ₹5 handling fee too.",
            ],
          },
          {
            heading: "How the money comes back",
            paras: [
              "Online payments through a shop's payment account are refunded automatically when the order is cancelled, to the card, bank or UPI account that paid; banks usually take 5 to 7 working days. A UPI payment made straight to the shop is refunded by the shop to the same UPI account.",
              "If money left your account but the payment failed, your bank reverses it on its own; for UPI this is usually by the next working day, under the Reserve Bank of India's rules.",
            ],
          },
          { heading: "If something goes wrong", paras: [`Use Report a problem on the order, or raise a complaint. ${COMPLAINT_TIMES}.`] },
          {
            heading: "Plans for businesses",
            paras: [
              "Businesses can cancel a VyapaarMate plan at any time; it stays until the end of the period already paid, and part periods are not refunded. If we charged a business by mistake, we refund it in full with a GST credit note.",
            ],
          },
        ]),
      };
  }
}

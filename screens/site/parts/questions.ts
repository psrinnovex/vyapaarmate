import { cityWords } from "@/features/cities";
import { platformFacts, type PlatformFacts } from "@/features/platform";

const beforeLaunch = ({ served }: PlatformFacts) => [
  { q: "When does VyapaarMate open?", a: `Soon, in ${cityWords(served)}. Pre-register and we message you when it opens in your area.` },
  { q: "What does pre-registering commit me to?", a: "Nothing. It is free, it is not an account or a contract, and you can ask us to take your name off at any time." }
];

/** The home page questions (W01), also given to search and answer engines as FAQ data and in /llms.txt. */
export const questions = () => {
  const facts = platformFacts();
  if (!facts.launch.open) return [...beforeLaunch(facts), ...QUESTIONS];
  return facts.served.everywhere ? QUESTIONS : [{ q: "Where is VyapaarMate open?", a: `In ${cityWords(facts.served)} for now. We add one city at a time: pre-register and we message you when it opens in your area.` }, ...QUESTIONS];
};

const QUESTIONS = [
  { q: "Do my customers need to install an app?", a: "No. They open your link or scan the QR standee at your counter and order in the browser. The VyapaarMate app is there for customers who want it, never required." },
  { q: "How does UPI money reach my bank?", a: "Customers pay your own UPI ID, so the money goes straight to your bank in seconds. VyapaarMate never holds it and takes no percentage. On any plan, payments can be confirmed automatically once you add your own Cashfree account." },
  { q: "What happens when the internet drops?", a: "Your phone keeps working. Every change is saved on the phone and sent, in order, when the internet is back, so no screen drifts. Customers see a change once it has arrived." },
  { q: "Who gets WhatsApp messages from my shop?", a: "Only customers who agreed. Order updates go to those who asked for them, and offers only to those who said yes to offers. Anyone can turn them off, from the next message." },
  { q: "What does each online order cost?", a: "A flat ₹10 to you and a ₹5 handling fee to your customer, shown on their bill, only for orders and bookings that come through VyapaarMate and are completed. Nothing for counter bills, cancelled or not-collected orders. Both come from a small prepaid balance you top up by UPI, so there are no bills to chase; your first ₹150 is on us." },
  { q: "Can I stop anytime?", a: "Yes. There is no contract and no setup fee. Stop paying and your shop moves to Free with all its data, or delete your account and your data with it." }
];

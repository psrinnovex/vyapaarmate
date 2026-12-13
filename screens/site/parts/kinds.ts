/** The kinds of shop the website describes (W03 /for/[kind]); the chips on W03 name these six. */

export type KindSlug = "tiffin-centre" | "salon" | "clinic" | "kirana" | "bakery" | "cloud-kitchen";

export interface Kind {
  slug: KindSlug;
  chip: string;
  name: string;
  /** "a tiffin centre" in "What changes for a tiffin centre" */
  article: string;
  h1: string;
  intro: string;
  sample: { label: string; href: string };
  board: { loc: string; en: string };
  clay: string;
  features: [string, string][];
  table: { choose: string; counter: string; payment: string; messages: string };
  compare: [KindSlug, KindSlug];
  description: string;
}

export const KINDS: Kind[] = [
  {
    slug: "tiffin-centre",
    chip: "Tiffin centres",
    name: "Tiffin centre",
    article: "a tiffin centre",
    h1: "For tiffin centres that run on the morning rush",
    intro: "Take orders before people reach the counter, get paid by UPI straight to your bank, and tell regulars when it's ready.",
    sample: { label: "See a sample tiffin centre", href: "/demo/s/sri-sai-tiffins" },
    board: { loc: "శ్రీ సాయి టిఫిన్స్", en: "Sri Sai Tiffins" },
    clay: "steaming_bowl",
    features: [
      ["Breakfast rush, in order", "Orders line up by arrival on your phone and counter screen. Accept in one tap; the kitchen tablet shows the ticket."],
      ["Sold out leaves by itself", "Set today's count for dosa batter or vada. At zero it disappears from the menu everywhere within a second."],
      ["Regulars come back", "Customers who agreed get one WhatsApp message when breakfast is ready, and your offers only if they said yes."]
    ],
    table: { choose: "Items and quantity", counter: "Orders by arrival", payment: "UPI or cash, before or at pickup", messages: "Ready for pickup" },
    compare: ["salon", "clinic"],
    description: "Order ahead, UPI payments to your bank and WhatsApp updates for tiffin centres. 0% commission."
  },
  {
    slug: "salon",
    chip: "Salons",
    name: "Salon",
    article: "a salon",
    h1: "For salons that run on appointments",
    intro: "Customers book a slot and a stylist from your link, the front desk sees the whole day, and regulars get a reminder the evening before.",
    sample: { label: "See a sample salon", href: "/demo/s/glow-salon" },
    board: { loc: "ಗ್ಲೋ ಸಲೂನ್", en: "Glow Salon" },
    clay: "barber_pole",
    features: [
      ["The day on one screen", "Bookings land on the front desk's calendar by stylist and time. Walk-ins fit into the gaps."],
      ["Fewer empty chairs", "Customers who agreed get one WhatsApp reminder the evening before, with a link to change the slot."],
      ["Paid at the salon", "UPI to your own bank or cash at the counter, each matched to its booking."]
    ],
    table: { choose: "Service, stylist, time", counter: "Day calendar", payment: "At the salon", messages: "Reminder the evening before" },
    compare: ["tiffin-centre", "clinic"],
    description: "Online booking by stylist and time, reminders on WhatsApp and UPI payments for salons"
  },
  {
    slug: "clinic",
    chip: "Clinics",
    name: "Clinic",
    article: "a clinic",
    h1: "For clinics that run on a token queue",
    intro: "Patients book a consultation or join today's queue from your link, see their turn coming live, and pay the fee by UPI. No medical records kept.",
    sample: { label: "See a sample clinic", href: "/demo/s/care-clinic" },
    board: { loc: "కేర్ క్లినిక్", en: "Care Clinic" },
    clay: "stethoscope",
    features: [
      ["The queue, live", "Patients see how many people are ahead of them, so they wait at home, not in the corridor."],
      ["Bookings by doctor", "Each doctor's slots in one place. Unlimited bookings on every plan, priced by the number of doctors."],
      ["No patient records", "We keep names, phone numbers and fees only. Never diagnoses, prescriptions or health details."]
    ],
    table: { choose: "Consultation, doctor, time or today's queue", counter: "Token queue", payment: "Flat fee at the clinic", messages: "\"2 people ahead of you\"" },
    compare: ["tiffin-centre", "salon"],
    description: "Consultation booking and a live token queue for clinics, with fees by UPI. No medical records kept."
  },
  {
    slug: "kirana",
    chip: "Kirana",
    name: "Kirana store",
    article: "a kirana store",
    h1: "For kirana stores that pack the list before customers arrive",
    intro: "Customers send their list from your link, you pack it and mark it ready for pickup, and each UPI payment is matched to its order.",
    sample: { label: "See a sample kirana store", href: "/demo/s/annapurna-kirana" },
    board: { loc: "अन्नपूर्णा किराना", en: "Annapurna Kirana" },
    clay: "shopping_cart",
    features: [
      ["Lists, not phone calls", "Customers pick from your items and quantities. You see one ticket to pack, in the order it came."],
      ["What runs out, leaves", "Set a count for milk or curd. At zero it leaves the menu everywhere within a second."],
      ["Pickup or delivery", "Mark it packed and the customer hears on WhatsApp. Add a delivery fee if you deliver."]
    ],
    table: { choose: "Items and quantity from your list", counter: "Lists to pack, by arrival", payment: "UPI or cash, at pickup or delivery", messages: "Packed and ready" },
    compare: ["tiffin-centre", "bakery"],
    description: "Grocery orders from your own link, packed and ready for pickup, with UPI matched to each order"
  },
  {
    slug: "bakery",
    chip: "Bakeries",
    name: "Bakery",
    article: "a bakery",
    h1: "For bakeries that sell out by evening",
    intro: "Customers order puffs for now and cakes for a date, pay by UPI, and hear when it's ready. What's sold out leaves the menu by itself.",
    sample: { label: "See a sample bakery", href: "/demo/s/fresh-bakes" },
    board: { loc: "ಫ್ರೆಶ್ ಬೇಕ್ಸ್", en: "Fresh Bakes" },
    clay: "birthday_cake",
    features: [
      ["Cakes for a date", "Cake orders come with the pickup date and the note to write, so nothing is lost on a slip of paper."],
      ["Today's batch, counted", "Set today's count of puffs. At zero they leave the menu everywhere within a second."],
      ["Veg and egg, marked", "Veg, egg and non-veg marks on every item, the way customers expect to see them."]
    ],
    table: { choose: "Items, or a cake for a date", counter: "Orders by pickup time", payment: "UPI before, or cash at pickup", messages: "Cake ready for pickup" },
    compare: ["tiffin-centre", "kirana"],
    description: "Orders and cake bookings for bakeries, with UPI payments and sold-out items leaving the menu by themselves"
  },
  {
    slug: "cloud-kitchen",
    chip: "Cloud kitchens",
    name: "Cloud kitchen",
    article: "a cloud kitchen",
    h1: "For cloud kitchens that cook to order",
    intro: "Take orders on your own link without a marketplace cut, send tickets to the kitchen tablet, and tell customers when the food is on its way.",
    sample: { label: "See a sample kitchen", href: "/demo/s/spice-box" },
    board: { loc: "స్పైస్ బాక్స్", en: "Spice Box" },
    clay: "takeout_box",
    features: [
      ["Your own link, no percentage", "0% commission, a flat ₹10 per completed online order. Customers pay your UPI ID and come back to you, not to a marketplace."],
      ["Tickets on the kitchen tablet", "Accepted orders show on the kitchen tablet with their notes, in the order they came."],
      ["On its way", "Customers who agreed hear on WhatsApp when it's cooked and when it leaves the kitchen."]
    ],
    table: { choose: "Items and quantity, for delivery", counter: "Orders by arrival, with kitchen tickets", payment: "UPI before delivery", messages: "Out for delivery" },
    compare: ["tiffin-centre", "bakery"],
    description: "Direct orders with 0% commission for cloud kitchens, kitchen tickets and WhatsApp delivery updates"
  }
];

export function kindBySlug(slug: string) {
  return KINDS.find((k) => k.slug === slug);
}

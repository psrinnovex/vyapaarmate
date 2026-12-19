import { randomInt } from "node:crypto";
import { cleanPhone, phonePattern, type Ticket } from "@/features/sync/model";
import { complaintSubject, SERIOUS_PROBLEMS, type ComplaintAbout, type ListingProblem } from "@/features/support/intake";
import { checkAttempts, failAttempt } from "@/server/auth/limits";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { commitSystem } from "@/server/sync/service";
import { PLATFORM } from "@/server/sync/store";

/**
 * Complaints and listing reports from the public forms. Each becomes a ticket in the platform's log
 * (features/support/intake.ts), which only the VyapaarMate team sees: the business named in it never
 * does, and the number typed on the form is kept as `contact`, not as a checked phone.
 */

const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** A ticket number to read out on a call: VM, the month in India, and five letters. */
export function ticketRef(now = Date.now()) {
  const month = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "2-digit", month: "2-digit" }).formatToParts(now);
  const part = (type: string) => month.find((p) => p.type === type)?.value ?? "00";
  let code = "";
  for (let i = 0; i < 5; i++) code += LETTERS[randomInt(LETTERS.length)];
  return `VM-${part("year")}${part("month")}-${code}`;
}

/** Ten a hour from one address, and five a day about one number or one business, across servers. */
async function allow(keys: { ip: string; phone?: string | null; shop?: string | null }) {
  const counted = [`intake:ip:${keys.ip}`];
  await checkAttempts(counted[0], 10, 60);
  if (keys.phone) {
    counted.push(`intake:phone:${keys.phone}`);
    await checkAttempts(counted[1], 5, 24 * 60);
  }
  if (keys.shop) {
    const key = `intake:shop:${keys.ip}:${keys.shop}`;
    counted.push(key);
    await checkAttempts(key, 5, 24 * 60);
  }
  await failAttempt(...counted);
}

async function newRef() {
  for (let i = 0; i < 5; i++) {
    const id = ticketRef();
    const taken = await query("SELECT 1 FROM vm.row WHERE tbl = 'tickets' AND id = $1", [id]);
    if (!taken.length) return id;
  }
  throw new HttpError(503, "We couldn't save that just now. Try again in a moment.");
}

async function file(ticket: Ticket, summary: string) {
  await commitSystem(PLATFORM, "ticket.opened", summary, [{ table: "tickets", op: "put", id: ticket.id, row: ticket }], "public");
  // The team's inbox alert, as for any new ticket (server/jobs/handlers.ts supportAlert).
  await enqueue("support.alert", { ticketId: ticket.id, subject: ticket.subject, from: ticket.from, priority: ticket.priority, reason: null }, { dedupe: `support.alert:${ticket.id}` });
  return ticket.id;
}

export interface ComplaintInput {
  about: ComplaintAbout;
  order: string;
  phone: string;
  what: string;
}

export async function fileComplaint(input: ComplaintInput, ip: string, now = Date.now()) {
  const phone = cleanPhone(input.phone);
  if (!phonePattern.test(phone)) throw new HttpError(400, "Enter a 10-digit mobile number.");
  const what = input.what.trim().slice(0, 1_000);
  if (what.length < 10) throw new HttpError(400, "Tell us what happened: at least 10 characters.");
  await allow({ ip, phone });
  const id = await newRef();
  const urgent = input.about === "A payment" || input.about === "Your data" || /money|charged|refund|unsafe|sick|fraud|threat/i.test(what);
  const ticket: Ticket = {
    id,
    shopId: null,
    from: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`,
    subject: complaintSubject(input.about, input.order),
    priority: urgent ? "HIGH" : "MEDIUM",
    status: "OPEN",
    at: now,
    detail: what,
    thread: [{ by: "customer", name: "Complainant", text: what, at: now }],
    type: input.about === "Your data" ? "data" : "complaint",
    contact: phone
  };
  return file(ticket, `Complaint ${id}: ${ticket.subject}`);
}

export interface ContactInput {
  name: string;
  phone: string;
  email: string;
  shop: string;
  message: string;
}

/** A message from the Contact page: a plain support ticket, answered on WhatsApp like a complaint. */
export async function fileContact(input: ContactInput, ip: string, now = Date.now()) {
  const phone = cleanPhone(input.phone);
  if (!phonePattern.test(phone)) throw new HttpError(400, "Enter a 10-digit mobile number.");
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (name.length < 2) throw new HttpError(400, "Enter your name.");
  const email = input.email.trim().slice(0, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter an email like name@example.com, or leave it empty.");
  const message = input.message.trim().slice(0, 1_000);
  if (message.length < 10) throw new HttpError(400, "Tell us a little more: at least 10 characters.");
  await allow({ ip, phone });
  const id = await newRef();
  const shop = input.shop.replace(/\s+/g, " ").trim().slice(0, 60);
  const ticket: Ticket = {
    id,
    shopId: null,
    from: shop ? `${name}, ${shop}` : name,
    subject: (shop ? `Message from ${shop}` : "Message from the website").slice(0, 80),
    priority: "MEDIUM",
    status: "OPEN",
    at: now,
    detail: email ? `${message}\nEmail: ${email}` : message,
    thread: [{ by: "customer", name, text: message, at: now }],
    contact: phone
  };
  return file(ticket, `Message ${id} from ${ticket.from}`);
}

export interface ReportInput {
  shopId: string;
  itemId?: string | null;
  problem: ListingProblem;
  detail: string;
}

export async function fileReport(input: ReportInput, ip: string, reporter: { phone: string | null; name?: string | null }, now = Date.now()) {
  const [shop] = await query<{ data: { name: string; status: string } }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [input.shopId]);
  if (!shop || shop.data.status !== "APPROVED") throw new HttpError(404, "This shop isn't on VyapaarMate.");
  let item: { name: string } | null = null;
  if (input.itemId) {
    const [row] = await query<{ data: { name: string } }>("SELECT data FROM vm.row WHERE tbl = 'items' AND id = $1 AND shop_id = $2", [input.itemId, input.shopId]);
    if (!row) throw new HttpError(404, "This item is no longer on the menu.");
    item = row.data;
  }
  await allow({ ip, shop: input.shopId });
  const id = await newRef();
  const detail = input.detail.trim().slice(0, 500);
  const ticket: Ticket = {
    id,
    shopId: null,
    from: reporter.phone ? `${reporter.name?.trim() || "Customer"}, from the shop page` : "Customer, from the shop page",
    subject: input.problem,
    priority: SERIOUS_PROBLEMS.includes(input.problem) ? "HIGH" : "MEDIUM",
    status: "OPEN",
    at: now,
    detail: [item ? `About ${item.name} at ${shop.data.name}` : `About ${shop.data.name}`, detail].filter(Boolean).join(". "),
    type: "listing",
    aboutShop: input.shopId,
    itemId: input.itemId ?? null,
    ...(reporter.phone ? { contact: reporter.phone } : {})
  };
  return file(ticket, `Listing report ${id}: ${input.problem} at ${shop.data.name}`);
}

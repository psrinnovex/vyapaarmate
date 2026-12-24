import { COMPANY } from "@/features/company";
import { iconPath } from "@/features/festivals";
import { platformFacts } from "@/features/platform";

/**
 * One layout for every email VyapaarMate sends: a plain-text part and an HTML part built from the
 * same pieces, so each mail reads the same in Gmail, Outlook and on a phone. Tables and inline
 * styles only (what mail apps support), the logo with its name as text, no tracking pixels.
 */

export interface Email {
  subject: string;
  text: string;
  html: string;
}

export interface EmailInput {
  subject: string;
  /** The grey line mail apps show after the subject. */
  preview?: string;
  heading: string;
  /** Paragraphs, in order. */
  body: string[];
  /** A sign-in code, set large. */
  code?: string;
  /** Label and value lines, such as an amount and a date. */
  rows?: [string, string][];
  /** One button. */
  action?: { label: string; url: string };
  /** Small print under the button, such as why the mail was sent. */
  note?: string;
}

const INK = "#000000";
const SMOKE = "#5B6259";
const RULE = "#DFE3DC";
const COUNTER = "#F2F4F0";
const SIGNAL = "#1EC926";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', Helvetica, Arial, sans-serif";

export const site = () => (process.env.NEXT_PUBLIC_APP_URL || process.env.VM_APP_URL || "https://www.vyapaarmate.com").replace(/\/$/, "");

export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function footerLines() {
  return [`VyapaarMate by ${COMPANY.legalName}`, COMPANY.office, COMPANY.email ? `Questions: ${COMPANY.email}` : null].filter((line): line is string => Boolean(line));
}

export function renderEmail(input: EmailInput): Email {
  const e = escapeHtml;
  const base = site();
  const text = [
    input.heading,
    "",
    ...input.body.flatMap((p) => [p, ""]),
    ...(input.code ? [`Your code: ${input.code}`, ""] : []),
    ...(input.rows?.length ? [...input.rows.map(([k, v]) => `${k}: ${v}`), ""] : []),
    ...(input.action ? [`${input.action.label}: ${input.action.url}`, ""] : []),
    ...(input.note ? [input.note, ""] : []),
    "--",
    ...footerLines(),
    base
  ].join("\n");

  const paragraph = (p: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${INK};">${e(p)}</p>`;
  const code = input.code
    ? `<div style="margin:8px 0 24px;padding:16px 20px;background:${COUNTER};border-radius:12px;font-size:32px;line-height:40px;font-weight:600;letter-spacing:8px;color:${INK};text-align:center;font-family:${FONT};">${e(input.code)}</div>`
    : "";
  const rows = input.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-top:1px solid ${RULE};">${input.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:12px 0;border-bottom:1px solid ${RULE};font-size:15px;color:${SMOKE};">${e(k)}</td><td align="right" style="padding:12px 0;border-bottom:1px solid ${RULE};font-size:15px;font-weight:600;color:${INK};">${e(v)}</td></tr>`
        )
        .join("")}</table>`
    : "";
  const action = input.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td style="background:${SIGNAL};border-radius:12px;"><a href="${e(input.action.url)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:600;color:${INK};text-decoration:none;font-family:${FONT};">${e(input.action.label)}</a></td></tr></table>
<p style="margin:0 0 24px;font-size:13px;line-height:20px;color:${SMOKE};">If the button doesn't open, copy this link: <a href="${e(input.action.url)}" style="color:${SMOKE};word-break:break-all;">${e(input.action.url)}</a></p>`
    : "";
  const note = input.note ? `<p style="margin:0;font-size:14px;line-height:21px;color:${SMOKE};">${e(input.note)}</p>` : "";
  const preview = input.preview
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${e(input.preview)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${e(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COUNTER};font-family:${FONT};-webkit-text-size-adjust:100%;">
${preview}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COUNTER};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px 16px;">
<a href="${e(base)}" style="text-decoration:none;color:${INK};"><img src="${e(base + iconPath("customer", platformFacts().icons.customer))}" width="32" height="32" alt="" style="vertical-align:middle;border:0;"> <span style="vertical-align:middle;font-size:18px;font-weight:600;color:${INK};">VyapaarMate</span></a>
</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid ${RULE};border-radius:16px;padding:32px 28px;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:32px;font-weight:600;color:${INK};">${e(input.heading)}</h1>
${input.body.map(paragraph).join("\n")}
${code}
${rows}
${action}
${note}
</td></tr>
<tr><td style="padding:20px 4px 0;font-size:13px;line-height:20px;color:${SMOKE};">
${footerLines().map(e).join("<br>")}<br><a href="${e(base)}" style="color:${SMOKE};">${e(base.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject: input.subject, text, html };
}

// ---------------------------------------------------------------- the emails we send

export function codeEmail(code: string, minutes: number): Email {
  return renderEmail({
    subject: `${code} is your VyapaarMate code`,
    preview: `It works for ${minutes} minutes`,
    heading: "Your sign-in code",
    body: [`Enter this code in VyapaarMate to continue. It works for ${minutes} minutes.`],
    code,
    note: "If you didn't ask for this code, you can ignore this email. Nobody can sign in without it, and VyapaarMate will never ask you to share it."
  });
}

export function resetEmail(link: string, minutes: number): Email {
  return renderEmail({
    subject: "Reset your VyapaarMate password",
    preview: `The link works for ${minutes} minutes`,
    heading: "Choose a new password",
    body: [`We got a request to reset the password for this email address. The link works for ${minutes} minutes and only once.`],
    action: { label: "Choose a new password", url: link },
    note: "If you didn't ask for this, ignore this email. Your password stays as it is."
  });
}

/**
 * Tells the support team a ticket is waiting: what it is about, how urgent, and a button to it in the
 * team console. Nothing the asker wrote and no phone number: the team reads those in the console.
 */
export function supportAlertEmail(input: { subject: string; from: string; priority: string; reason?: string | null; url: string }): Email {
  const urgent = input.priority === "HIGH";
  const heading = `${urgent ? "Urgent ticket" : "New ticket"}: ${input.subject}`;
  return renderEmail({
    subject: heading,
    preview: `${input.from}${input.reason ? `, ${input.reason}` : ""}`,
    heading,
    body: [`From ${input.from}.${input.reason ? ` Mitra handed it over: ${input.reason}.` : ""}`, urgent ? "Reply within 4 hours." : "Reply within 24 hours."],
    action: { label: "Open the ticket", url: input.url },
    note: "You get this email because this address is VyapaarMate's support inbox."
  });
}

/**
 * An invite to join a business's team, for someone added by email (no mobile number). The button
 * opens the console's sign-in with the address filled in; the Business app takes the same email.
 */
export function teamInviteEmail(input: { name: string; by: string; shop: string; job: string; url: string }): Email {
  return renderEmail({
    subject: `${input.by} added you to ${input.shop} on VyapaarMate`,
    preview: `Sign in with this email as ${input.job}`,
    heading: `Join ${input.shop} on VyapaarMate`,
    body: [
      `Hello ${input.name},`,
      `${input.by} added you to the team as ${input.job}. Sign in with this email address and the code we send to it, no password needed.`,
      "On a phone, open the VyapaarMate Business app, tap Sign in and get the code with this email."
    ],
    action: { label: "Sign in to VyapaarMate", url: input.url },
    note: "You get this email because the business added this address to its team. If you don't know them, ignore it: nobody can sign in without the code."
  });
}

/** An invite to the VyapaarMate team console: choose a password, then set up the authenticator app. */
export function consoleInviteEmail(input: { name: string; by: string; role: string; url: string; days: number }): Email {
  return renderEmail({
    subject: `${input.by} invited you to the VyapaarMate team`,
    preview: `Join the team console as ${input.role}`,
    heading: "Join the VyapaarMate team",
    body: [
      `Hello ${input.name},`,
      `${input.by} added you to the team console as ${input.role}. Choose a password, then set up an authenticator app on your phone for the second step.`,
      `The link works for ${input.days} days and only once.`
    ],
    action: { label: "Choose a password", url: input.url },
    note: "You get this email because someone on the VyapaarMate team added this address. If you don't expect it, ignore it: nobody can sign in without the link."
  });
}

/** Tells every Admin that our payment keys or payout account were changed, so a wrong change is seen at once. */
export function adminAlertEmail(input: { title: string; body: string; url: string }): Email {
  return renderEmail({
    subject: input.title,
    preview: input.body,
    heading: input.title,
    body: [input.body, "If you don't expect this change, open Settings, put the right values back and tell the other Admins."],
    action: { label: "Open Settings", url: input.url },
    note: "Every Admin on the VyapaarMate team gets this email when payment settings change."
  });
}

/** A notice to a shop owner (plan, payments, refunds), with a button to the right screen. */
export function ownerNoticeEmail(input: { name?: string | null; title: string; body: string; url: string }): Email {
  return renderEmail({
    subject: input.title,
    preview: input.body.slice(0, 120),
    heading: input.title,
    body: [input.name ? `Hello ${input.name},` : "Hello,", input.body],
    action: { label: "Open VyapaarMate", url: input.url },
    note: "You get this email because you own this business on VyapaarMate."
  });
}

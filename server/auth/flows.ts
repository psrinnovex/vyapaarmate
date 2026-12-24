import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { platformFacts, SIGNUPS_PAUSED } from "@/features/platform";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { pool, query, tx } from "@/server/db";
import { body, clientIp, HttpError, json } from "@/server/http";
import { recordAudit } from "@/server/admin/audit";
import { requireInvited, requireOnTheList } from "@/server/launch";
import { resetEmail } from "@/server/notify/email";
import { codeRoutes, sendEmail } from "@/server/notify/senders";
import { isSealed, open, seal } from "@/server/secrets";
import { checkAttempts, clearAttempts, failAttempt } from "./limits";
import { startCode, startEmailCode, verifyCode } from "./otp";
import { checkPassword, hashPassword, passwordProblem } from "./passwords";
import { cleanDevice, clearSessionCookie, createSession, DEVICE_HEADER, endSession, publicAccount, readSession, requireSession, setSessionCookie, type Account } from "./session";
import { checkTotp, newTotpSecret, otpauthUrl } from "./totp";
import { newId, newToken, pepper, recoveryCode, sha256 } from "./tokens";

/**
 * Sign-in for the three apps.
 * - Customers: phone and a code (or, for older accounts, email and password).
 * - Businesses: phone and password, or phone and a code.
 * - Customers, businesses and new registrations can also get the code by email, while phone codes
 *   are not set up (no WhatsApp yet): such an account has no checked phone.
 * - Admins: work email and password, then an authenticator code (or a recovery code).
 */

const ACCOUNT_COLUMNS = "id, phone, email, name, role, shop_id, job, totp_secret, password_hash, disabled_at";

/** Why someone already on VyapaarMate can't start a new sign-up: owners add more businesses once signed in. */
const joinTaken = (account: { role: string }, by: "number" | "email") =>
  account.role === "owner"
    ? `This ${by} already runs a business on VyapaarMate. Sign in, then choose Add another business.`
    : `This ${by} is on a business's team. Register your own business with another ${by}.`;

const phone = z
  .string()
  .transform((v) => cleanPhone(v))
  .refine((v) => phonePattern.test(v), "Enter a 10-digit Indian mobile number.");
const kind = z.enum(["web", "app"]).default("web");
const purpose = z.enum(["customer", "business", "join"]);
const email = z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(120);

async function accountByPhone(value: string) {
  const [account] = await query<Account>(`SELECT ${ACCOUNT_COLUMNS} FROM vm.account WHERE phone = $1`, [value]);
  return account ?? null;
}

async function accountByEmail(value: string) {
  const [account] = await query<Account>(`SELECT ${ACCOUNT_COLUMNS} FROM vm.account WHERE email = $1`, [value]);
  return account ?? null;
}

/** Reads a request body already parsed as JSON, like `body` does. */
function checked<S extends z.ZodTypeAny>(data: unknown, schema: S): z.output<S> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "That request could not be read.");
  return parsed.data;
}

/** New customer accounts can be paused in the team console; people who have one still sign in. */
function requireSignupsOpen(account: Account | null, purpose: "customer" | "business" | "join") {
  if (purpose === "customer" && !account && platformFacts().paused.signups) throw new HttpError(503, SIGNUPS_PAUSED);
}

const worksForBusiness = (account: Account | null) => Boolean(account && (account.role === "owner" || account.role === "staff"));

function deviceOf(request: Request) {
  return cleanDevice(request.headers.get(DEVICE_HEADER)) ?? newId("dev").replace("_", "");
}

/** Answers with the signed-in account; web gets a cookie, the apps get the token in the body. */
async function signedIn(request: Request, account: Account, sessionKind: "web" | "app", twoStepOk = true) {
  if (account.disabled_at) throw new HttpError(403, "This account is switched off. Contact VyapaarMate support.");
  await requireInvited(account);
  const device = deviceOf(request);
  const { token, maxAge } = await createSession(account, device, sessionKind, twoStepOk);
  const next = account.role === "admin" && !twoStepOk ? "two-step" : null;
  const response = json({ account: publicAccount(account), device, next, ...(sessionKind === "app" ? { token } : {}) });
  return sessionKind === "web" ? setSessionCookie(response as NextResponse, token, maxAge) : response;
}

// ---------- Codes ----------

/** Where codes can go right now, so the screens offer only what works: { phone, email }. */
export async function codeOptions() {
  return json(codeRoutes());
}

export async function requestCode(request: Request) {
  const input = await body(request, z.union([z.object({ phone, purpose }), z.object({ email, purpose })]));
  // Before launch, no code goes to someone who couldn't come in with it.
  await requireOnTheList("email" in input ? { phone: null, email: input.email } : { phone: input.phone, email: null }, clientIp(request));
  if ("email" in input) return requestEmailSignInCode(request, input.email, input.purpose);
  if (input.purpose === "business") {
    const account = await accountByPhone(input.phone);
    if (!account || (account.role !== "owner" && account.role !== "staff")) {
      throw new HttpError(404, "No business uses this number. Check it, or register your business first.");
    }
  }
  if (input.purpose === "customer" && platformFacts().paused.signups) requireSignupsOpen(await accountByPhone(input.phone), input.purpose);
  const result = await startCode(input.phone, input.purpose, clientIp(request));
  return json(result);
}

export async function confirmCode(request: Request) {
  const raw = await body(request, z.record(z.string(), z.unknown()));
  // A code sent by email comes back with the address and no phone.
  if (raw.phone === undefined && typeof raw.email === "string") return confirmEmailSignIn(request, raw);
  const input = checked(
    raw,
    z.object({
      otpId: z.string().max(40),
      phone,
      code: z.string().max(10),
      purpose,
      kind,
      name: z.string().trim().max(80).optional(),
      email: z.string().trim().toLowerCase().email().max(120).optional().or(z.literal(""))
    })
  );
  await verifyCode(input.otpId, input.phone, input.code, input.purpose);
  let account = await accountByPhone(input.phone);
  if (!account && input.purpose === "customer") {
    // Someone signed in with an email adds their phone: it joins their account.
    const current = await readSession(request);
    if (current && !current.account.phone && current.account.role !== "admin") {
      await query("UPDATE vm.account SET phone = $2 WHERE id = $1", [current.account.id, input.phone]);
      account = await accountByPhone(input.phone);
    }
  }
  if (input.purpose === "business") {
    if (!account || (account.role !== "owner" && account.role !== "staff")) throw new HttpError(404, "No business uses this number.");
  } else if (input.purpose === "join" && account && account.shop_id) {
    throw new HttpError(409, joinTaken(account, "number"));
  } else if (!account) {
    requireSignupsOpen(account, input.purpose);
    const id = newId("a");
    const email = input.email || null;
    if (email) {
      const [taken] = await query("SELECT 1 FROM vm.account WHERE email = $1", [email]);
      if (taken) throw new HttpError(409, "That email is on another account. Sign in with it, or leave it out.");
    }
    await query("INSERT INTO vm.account (id, phone, email, name, role) VALUES ($1, $2, $3, $4, 'customer')", [id, input.phone, email, input.name ?? ""]);
    account = (await accountByPhone(input.phone))!;
  } else if (input.name && !account.name) {
    await query("UPDATE vm.account SET name = $2 WHERE id = $1", [account.id, input.name]);
    account = { ...account, name: input.name };
  }
  if (account.role === "admin") throw new HttpError(403, "Admins sign in with their work email.");
  return signedIn(request, account, input.kind);
}

// ---------- Signing in with a code sent by email ----------

async function requestEmailSignInCode(request: Request, address: string, why: z.infer<typeof purpose>) {
  if (why === "business" && !worksForBusiness(await accountByEmail(address))) {
    throw new HttpError(404, "No business uses this email. Check it, or register your business first.");
  }
  if (why === "customer" && platformFacts().paused.signups) requireSignupsOpen(await accountByEmail(address), why);
  return json(await startEmailCode(address, why, clientIp(request)));
}

async function confirmEmailSignIn(request: Request, raw: Record<string, unknown>) {
  const input = checked(
    raw,
    z.object({ otpId: z.string().max(40), email, code: z.string().max(10), purpose, kind, name: z.string().trim().max(80).optional() })
  );
  await verifyCode(input.otpId, input.email, input.code, input.purpose);
  let account = await accountByEmail(input.email);
  if (input.purpose === "business") {
    if (!account || !worksForBusiness(account)) throw new HttpError(404, "No business uses this email.");
  } else if (input.purpose === "join" && account?.shop_id) {
    throw new HttpError(409, joinTaken(account, "email"));
  } else if (!account) {
    requireSignupsOpen(account, input.purpose);
    const id = newId("a");
    await query("INSERT INTO vm.account (id, email, name, role) VALUES ($1, $2, $3, 'customer')", [id, input.email, input.name ?? ""]);
    account = (await accountByEmail(input.email))!;
  } else if (input.name && !account.name) {
    await query("UPDATE vm.account SET name = $2 WHERE id = $1", [account.id, input.name]);
    account = { ...account, name: input.name };
  }
  if (account.role === "admin") throw new HttpError(403, "Admins sign in with their work email and password.");
  return signedIn(request, account, input.kind);
}

// ---------- Email codes (checking an address on a signed-in account) ----------

export async function requestEmailCode(request: Request) {
  const input = await body(request, z.object({ email: z.string().trim().toLowerCase().email().max(120) }));
  const session = await readSession(request);
  if (!session) throw new HttpError(401, "Sign in to continue.");
  const [taken] = await query<{ id: string }>("SELECT id FROM vm.account WHERE email = $1", [input.email]);
  if (taken && taken.id !== session.account.id) throw new HttpError(409, "That email is on another account. Use a different one.");
  return json(await startEmailCode(input.email, `email:${session.account.id}`, clientIp(request)));
}

export async function confirmEmailCode(request: Request) {
  const input = await body(request, z.object({ otpId: z.string().max(40), email: z.string().trim().toLowerCase().email().max(120), code: z.string().max(10) }));
  const session = await readSession(request);
  if (!session) throw new HttpError(401, "Sign in to continue.");
  await verifyCode(input.otpId, input.email, input.code, `email:${session.account.id}`);
  try {
    await query("UPDATE vm.account SET email = $2 WHERE id = $1", [session.account.id, input.email]);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new HttpError(409, "That email is on another account. Use a different one.");
    throw error;
  }
  return json({ account: publicAccount({ ...session.account, email: input.email }) });
}

// ---------- Passwords ----------

export async function passwordSignIn(request: Request) {
  const input = await body(request, z.object({ login: z.string().trim().max(120), password: z.string().max(200), kind, app: z.enum(["customer", "business", "admin"]) }));
  const login = input.login.includes("@") ? input.login.toLowerCase() : cleanPhone(input.login);
  const ip = clientIp(request);
  await checkAttempts(`login:${login}`, 8, 15);
  await checkAttempts(`ip:${ip}`, 40, 15);
  const [account] = await query<Account>(`SELECT ${ACCOUNT_COLUMNS} FROM vm.account WHERE ${login.includes("@") ? "email" : "phone"} = $1`, [login]);
  const fits = account && (input.app === "admin" ? account.role === "admin" : input.app === "business" ? account.role === "owner" || account.role === "staff" : account.role !== "admin");
  const ok = await checkPassword(input.password, fits ? account.password_hash : null);
  if (!ok || !account) {
    await failAttempt(`login:${login}`, `ip:${ip}`);
    throw new HttpError(401, input.app === "admin" ? "That email and password don't match." : "That number or email and password don't match.");
  }
  await clearAttempts(`login:${login}`);
  if (account.role === "admin" && input.kind === "app") throw new HttpError(403, "Admins sign in on the web.");
  return signedIn(request, account, input.kind, account.role !== "admin");
}

/** The admin's authenticator secret is kept sealed (server/secrets.ts), bound to their account. */
export const sealAuthenticator = (accountId: string, secret: string) => seal(secret, `totp:${accountId}`);

/** The secret, and whether the saved copy should be sealed again: saved plain, or with the previous key. */
function authenticatorSecret(accountId: string, stored: string | null) {
  if (!stored) return null;
  if (!isSealed(stored)) return { secret: stored, reseal: true };
  const { value, stale } = open(stored, `totp:${accountId}`);
  return { secret: value, reseal: stale };
}

/**
 * A new code from the admin's authenticator, asked again before our payment keys or payout account
 * change: an unlocked computer alone must not be enough. Recovery codes don't count here.
 */
export async function requireFreshCode(accountId: string | null, code: string) {
  const [account] = accountId ? await query<{ totp_secret: string | null }>("SELECT totp_secret FROM vm.account WHERE id = $1 AND role = 'admin' AND disabled_at IS NULL", [accountId]) : [];
  if (!accountId || !account) throw new HttpError(403, "Only an Admin on the VyapaarMate team can do this");
  await checkAttempts(`two-step:${accountId}`, 6, 15);
  const found = authenticatorSecret(accountId, account.totp_secret);
  if (!found || !checkTotp(found.secret, code)) {
    await failAttempt(`two-step:${accountId}`);
    throw new HttpError(400, "That code is not right. Use the newest code in your authenticator app");
  }
  await clearAttempts(`two-step:${accountId}`);
}

export async function twoStep(request: Request) {
  const input = await body(request, z.object({ code: z.string().max(20), recovery: z.boolean().default(false) }));
  const session = await readSession(request);
  if (!session || session.account.role !== "admin") throw new HttpError(401, "Sign in with your email and password first.");
  if (session.twoStepOk) return json({ account: publicAccount(session.account), next: null });
  await checkAttempts(`two-step:${session.account.id}`, 6, 15);
  let ok = false;
  let left: number | null = null;
  if (input.recovery) {
    const hash = sha256(`${input.code.trim().toUpperCase()}:${pepper()}`);
    const [used] = await query("UPDATE vm.recovery_code SET used_at = now() WHERE account_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING 1", [session.account.id, hash]);
    ok = Boolean(used);
    if (ok) left = (await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.recovery_code WHERE account_id = $1 AND used_at IS NULL", [session.account.id]))[0].n;
  } else {
    const found = authenticatorSecret(session.account.id, session.account.totp_secret);
    ok = Boolean(found) && checkTotp(found!.secret, input.code);
    // A secret saved before sealing, or sealed with the previous key, is sealed with the current key once used.
    if (ok && found!.reseal) {
      await query("UPDATE vm.account SET totp_secret = $2 WHERE id = $1", [session.account.id, sealAuthenticator(session.account.id, found!.secret)]).catch(() => undefined);
    }
  }
  if (!ok) {
    await failAttempt(`two-step:${session.account.id}`);
    throw new HttpError(401, input.recovery ? "That recovery code is not right, or was already used." : "That code is not right. Check the time on your phone and try the newest code.");
  }
  await clearAttempts(`two-step:${session.account.id}`);
  await query("UPDATE vm.session SET two_step_ok = true WHERE token_hash = $1", [session.tokenHash]);
  await recordAudit({ grant: { accountId: session.account.id, name: session.account.name, ip: clientIp(request) }, kind: "sign-in", did: input.recovery ? `Signed in with a recovery code, ${left} left` : "Signed in", on: "Team console" });
  return json({ account: publicAccount(session.account), next: null, recoveryCodesLeft: left });
}

// ---------- First-time authenticator ----------

/** Ties a new authenticator secret to the admin it was made for, so setup only takes a secret this server made. */
const setupTicket = (accountId: string, secret: string) => createHmac("sha256", pepper()).update(`totp-setup:${accountId}:${secret}`).digest("base64url");

/** An admin who signed in with their password but has no authenticator yet: a new secret to add to one. */
export async function twoStepSetup(request: Request) {
  const session = await readSession(request);
  if (!session || session.account.role !== "admin") throw new HttpError(401, "Sign in with your email and password first.");
  if (session.account.totp_secret) return json({ needed: false });
  const secret = newTotpSecret();
  return json({ needed: true, secret, uri: otpauthUrl(secret, session.account.email ?? session.account.id), ticket: setupTicket(session.account.id, secret) });
}

/**
 * Saves the authenticator once a code from it checks out (sealed, as twoStep reads it), finishes
 * this sign-in, and gives 10 new recovery codes. Only their hashes are kept, so this is the one
 * time they are shown. An account that already has an authenticator can't be given another here.
 */
export async function finishTwoStepSetup(request: Request) {
  const input = await body(request, z.object({ secret: z.string().max(64), ticket: z.string().max(100), code: z.string().max(20) }));
  const session = await readSession(request);
  if (!session || session.account.role !== "admin") throw new HttpError(401, "Sign in with your email and password first.");
  const id = session.account.id;
  await checkAttempts(`two-step:${id}`, 6, 15);
  const expected = Buffer.from(setupTicket(id, input.secret));
  const given = Buffer.from(input.ticket);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new HttpError(400, "This setup code has expired. Reload the page and scan the new one.");
  if (!checkTotp(input.secret, input.code)) {
    await failAttempt(`two-step:${id}`);
    throw new HttpError(401, "That code is not right. Check the time on your phone and try the newest code.");
  }
  const recovery = Array.from({ length: 10 }, () => recoveryCode());
  await tx(async (db) => {
    const { rowCount } = await db.query("UPDATE vm.account SET totp_secret = $2 WHERE id = $1 AND totp_secret IS NULL", [id, sealAuthenticator(id, input.secret)]);
    if (!rowCount) throw new HttpError(409, "Two-step is already set up for this account. Sign in with a code from your authenticator.");
    await db.query("DELETE FROM vm.recovery_code WHERE account_id = $1", [id]);
    for (const code of recovery) await db.query("INSERT INTO vm.recovery_code (account_id, code_hash) VALUES ($1, $2)", [id, sha256(`${code}:${pepper()}`)]);
    await db.query("UPDATE vm.session SET two_step_ok = true WHERE token_hash = $1", [session.tokenHash]);
  });
  await clearAttempts(`two-step:${id}`);
  await recordAudit({ grant: { accountId: id, name: session.account.name, ip: clientIp(request) }, kind: "sign-in", did: "Set up the authenticator and signed in", on: "Team console" });
  return json({ account: publicAccount(session.account), next: null, recoveryCodes: recovery });
}

export async function me(request: Request) {
  const session = await readSession(request);
  if (!session) return json({ account: null });
  return json({ account: publicAccount(session.account), next: session.account.role === "admin" && !session.twoStepOk ? "two-step" : null, device: session.device });
}

export async function signOut(request: Request) {
  const session = await readSession(request);
  if (session) await endSession(session);
  return clearSessionCookie(json({ ok: true }) as NextResponse);
}

// ---------- Devices ----------

/** The handle a device list uses for a session: never the token or its full hash. */
const sessionHandle = (tokenHash: string) => tokenHash.slice(0, 16);

/** B48 and the account pages: where this account is signed in, newest first. */
export async function listSessions(request: Request) {
  const session = await requireSession(request);
  const rows = await query<{ token_hash: string; kind: "web" | "app"; device: string; created_at: Date; last_seen: Date }>(
    "SELECT token_hash, kind, device, created_at, last_seen FROM vm.session WHERE account_id = $1 AND expires_at > now() ORDER BY last_seen DESC LIMIT 50",
    [session.account.id]
  );
  return json({
    sessions: rows.map((row) => ({
      id: sessionHandle(row.token_hash),
      kind: row.kind,
      createdAt: new Date(row.created_at).getTime(),
      lastSeen: new Date(row.last_seen).getTime(),
      current: row.token_hash === session.tokenHash
    }))
  });
}

/** Signs one other device out (DELETE ?id=<handle>), or every other device (?id=others). */
export async function endOtherSession(request: Request) {
  const session = await requireSession(request);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (id === "others") {
    const { rowCount } = await pool().query("DELETE FROM vm.session WHERE account_id = $1 AND token_hash <> $2", [session.account.id, session.tokenHash]);
    return json({ ok: true, signedOut: rowCount ?? 0 });
  }
  if (!/^[0-9a-f]{16}$/.test(id)) throw new HttpError(400, "Choose a device to sign out.");
  if (sessionHandle(session.tokenHash) === id) throw new HttpError(400, "To sign out this device, use Sign out.");
  const { rowCount } = await pool().query("DELETE FROM vm.session WHERE account_id = $1 AND left(token_hash, 16) = $2", [session.account.id, id]);
  if (!rowCount) throw new HttpError(404, "That device is already signed out.");
  return json({ ok: true, signedOut: rowCount });
}

// ---------- Forgotten passwords ----------

export async function requestReset(request: Request) {
  const input = await body(request, z.object({ email: z.string().trim().toLowerCase().email().max(120) }));
  await checkAttempts(`reset:${clientIp(request)}`, 10, 60);
  await failAttempt(`reset:${clientIp(request)}`);
  const [account] = await query<Account>(`SELECT ${ACCOUNT_COLUMNS} FROM vm.account WHERE email = $1 AND disabled_at IS NULL`, [input.email]);
  if (account) {
    const token = newToken();
    await query("INSERT INTO vm.reset_token (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '30 minutes')", [sha256(token), account.id]);
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    const link = `${base}/reset-password/new?token=${token}&email=${encodeURIComponent(input.email)}`;
    await sendEmail(input.email, resetEmail(link, 30));
  }
  // Same answer either way, so the form can't be used to find out who has an account.
  return json({ ok: true });
}

export async function resetPassword(request: Request) {
  const input = await body(request, z.object({ token: z.string().max(100), password: z.string().max(200), kind }));
  const problem = passwordProblem(input.password);
  if (problem) throw new HttpError(400, problem);
  const [row] = await query<{ account_id: string }>(
    "UPDATE vm.reset_token SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING account_id",
    [sha256(input.token)]
  );
  if (!row) throw new HttpError(400, "This link has expired or was already used. Ask for a new one.");
  await query("UPDATE vm.account SET password_hash = $2 WHERE id = $1", [row.account_id, await hashPassword(input.password)]);
  // Every other device signs in again with the new password; this one is signed in (admins still do the two-step check).
  await query("DELETE FROM vm.session WHERE account_id = $1", [row.account_id]);
  const [account] = await query<Account>(`SELECT ${ACCOUNT_COLUMNS} FROM vm.account WHERE id = $1`, [row.account_id]);
  if (account.role === "admin" && input.kind === "app") throw new HttpError(403, "Admins sign in on the web.");
  return signedIn(request, account, input.kind, account.role !== "admin");
}

export async function setPassword(request: Request) {
  const input = await body(request, z.object({ password: z.string().max(200), current: z.string().max(200).optional() }));
  const session = await readSession(request);
  if (!session || (session.account.role === "admin" && !session.twoStepOk)) throw new HttpError(401, "Sign in to continue.");
  if (session.account.password_hash && !(await checkPassword(input.current ?? "", session.account.password_hash))) throw new HttpError(400, "Your current password is not right.");
  const problem = passwordProblem(input.password);
  if (problem) throw new HttpError(400, problem);
  await query("UPDATE vm.account SET password_hash = $2 WHERE id = $1", [session.account.id, await hashPassword(input.password)]);
  await query("DELETE FROM vm.session WHERE account_id = $1 AND token_hash <> $2", [session.account.id, session.tokenHash]);
  return json({ ok: true });
}

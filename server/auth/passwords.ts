import bcrypt from "bcryptjs";

/** Passwords are stored as bcrypt hashes (cost 12). Plain passwords never reach the database or logs. */

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

let decoy: Promise<string> | null = null;

export async function checkPassword(password: string, hash: string | null | undefined) {
  // Always spend the same time, so a missing account looks like a wrong password.
  decoy ??= bcrypt.hash("decoy-password-not-used", 12);
  const ok = await bcrypt.compare(password, hash || (await decoy));
  return Boolean(hash) && ok;
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (password.length > 128) return "Use 128 characters or fewer.";
  if (/^\d+$/.test(password)) return "Add some letters, not only digits.";
  return null;
}

/**
 * Each staff role's own colour, the same on the website and the phone app: the role chip's fill and
 * text, and `ink`, the role's colour as text on white (the row's Edit link). Text is 5:1 or better
 * on its fill and on white.
 */
export interface RoleTone {
  bg: string;
  fg: string;
  ink: string;
}

const TONES: Record<string, RoleTone> = {
  Owner: { bg: "#000000", fg: "#ffffff", ink: "#000000" },
  Manager: { bg: "#e5f0fb", fg: "#0b5cad", ink: "#0b5cad" },
  Cashier: { bg: "#e7f8e5", fg: "#06702a", ink: "#06702a" },
  Receptionist: { bg: "#dcf3ef", fg: "#0b6b60", ink: "#0b6b60" },
  "Service staff": { bg: "#fdeadf", fg: "#a34410", ink: "#a34410" },
  Kitchen: { bg: "#f7e6f0", fg: "#8a2363", ink: "#8a2363" }
};

/** A role's colours; a role the app doesn't know yet gets the plain chip. */
export function roleTone(role: string): RoleTone {
  return TONES[role] ?? { bg: "#f2f4f0", fg: "#000000", ink: "#000000" };
}

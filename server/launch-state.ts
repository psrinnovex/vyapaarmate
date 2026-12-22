import type { Guest } from "@/features/launch";

/**
 * Who the team invited before launch, as server/platform.ts last read it. Kept apart from the public
 * facts (features/platform.ts): the list holds people's numbers and never leaves the server, except to
 * the team's Settings.
 */

/** As saved in vm.platform_setting under "launch". No row: open, with nobody invited. */
export interface SavedLaunch {
  open: boolean;
  day: number | null;
  guests: Guest[];
}

const shared = globalThis as { __vmGuests?: string[] };

export function applyLaunch(saved: SavedLaunch | null) {
  shared.__vmGuests = (saved?.guests ?? []).map((guest) => guest.who);
}

export const invitedKeys = () => shared.__vmGuests ?? [];

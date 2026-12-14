import { Ai11SalonBoard } from "./parts/AI11-salon-live";

/** The live board is in parts/AI11-salon-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi11Salon() {
  return <Ai11SalonBoard />;
}

export const title = "Salon week ahead";

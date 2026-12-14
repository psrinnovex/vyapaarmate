import { Ai1TodayBoard } from "./parts/AI1-today-live";

/** The live board is in parts/AI1-today-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi1Today() {
  return <Ai1TodayBoard />;
}

export const title = "Today's plan (morning)";

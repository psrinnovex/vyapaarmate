import { Ai4WeeklyBoard } from "./parts/AI4-weekly-live";

/** The live board is in parts/AI4-weekly-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi4Weekly() {
  return <Ai4WeeklyBoard />;
}

export const title = "Weekly report";

import { Ai8InsightsBoard } from "./parts/AI8-insights-live";

/** The live board is in parts/AI8-insights-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi8Insights() {
  return <Ai8InsightsBoard />;
}

export const title = "Insights (console)";

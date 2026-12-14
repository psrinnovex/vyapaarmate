import { Ai9ExperimentsBoard } from "./parts/AI9-experiments-live";

/** The live board is in parts/AI9-experiments-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi9Experiments() {
  return <Ai9ExperimentsBoard />;
}

export const title = "Tests and results (console)";

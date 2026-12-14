import { Ai6AccuracyBoard } from "./parts/AI6-accuracy-live";

/** The live board is in parts/AI6-accuracy-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi6Accuracy() {
  return <Ai6AccuracyBoard />;
}

export const title = "How good are the predictions";

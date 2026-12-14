import { Ai3TipBoard } from "./parts/AI3-tip-live";

/** The live board is in parts/AI3-tip-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi3Tip() {
  return <Ai3TipBoard />;
}

export const title = "A tip, with its reasons";

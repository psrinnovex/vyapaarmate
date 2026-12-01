import { WaitingStep } from "./parts/review";

/** B10 Waiting for approval. The working step lives in parts/review.tsx. */
export default function ScreenB10Waiting() {
  return <WaitingStep />;
}

export const title = "Waiting for approval";

import { Ai10ClinicBoard } from "./parts/AI10-clinic-live";

/** The live board is in parts/AI10-clinic-live.tsx (a client module); this page keeps its title on the server. */
export default function ScreenAi10Clinic() {
  return <Ai10ClinicBoard />;
}

export const title = "Clinic day ahead";

import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/AI1-today";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}

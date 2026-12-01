import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/AI10-clinic";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}

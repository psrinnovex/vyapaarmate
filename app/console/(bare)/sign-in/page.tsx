import type { Metadata } from "next";
import Screen, { title } from "@/screens/console/B62-console-sign-in";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}

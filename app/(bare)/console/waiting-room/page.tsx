import type { Metadata } from "next";
import Screen, { title } from "@/screens/bare/B57-waiting-room";
import "@/screens/console/live.css";

export const metadata: Metadata = { title };

export default function Page() {
  return <Screen />;
}

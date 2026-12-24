import { ConsoleMain } from "@/ui/vm";
import { LookBoardView } from "./parts/look";

/** A26 Icon and festivals: the app icon and the festivals the team plans for customers and businesses */
export default function ScreenA26Festivals() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <h1 className="d" style={{ fontSize: "32px" }}>Icon and festivals</h1>
      <LookBoardView />
    </ConsoleMain>
  );
}

export const title = "Icon and festivals";

import { ConsoleMain } from "@/ui/vm";
import { SettingsBoard } from "./parts/settings";

/** A20 Settings */
export default function ScreenA20Settings() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <h1 className="d" style={{ fontSize: "32px" }}>Settings</h1>
      <SettingsBoard />
    </ConsoleMain>
  );
}

export const title = "Settings";

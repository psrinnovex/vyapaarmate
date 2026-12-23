import { ConsoleMain } from "@/ui/vm";
import { TeamBoard } from "./parts/team";

/** A13 Team and access */
export default function ScreenA13Team() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <TeamBoard />
      <p className="muted" style={{ fontSize: 13, marginTop: 20 }}>
        Everyone signs in with a password and an authenticator app. Every change here is in the audit log.
      </p>
    </ConsoleMain>
  );
}

export const title = "Team and access";

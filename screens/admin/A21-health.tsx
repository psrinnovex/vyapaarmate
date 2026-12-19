import Link from "@/ui/link";
import { Suspense } from "react";
import { ConsoleMain } from "@/ui/vm";
import { HealthLive } from "./parts/health-live";

/** A21 System health, from the server's own numbers. */
export default function ScreenA21Health() {
  return (
    <ConsoleMain admin style={{ padding: "20px 24px 32px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          System health
        </h1>
        <Link className="btn danger sm" href="/admin/breach" transitionTypes={["nav-forward"]}>
          Start an incident
        </Link>
      </div>
      <Suspense fallback={null}>
        <HealthLive />
      </Suspense>
    </ConsoleMain>
  );
}

export const title = "System health";

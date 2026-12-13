import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { HelpLive } from "./parts/B40-help-live";
import "./shop-ops.css";
import { urgentLine } from "@/features/company";

/** B40 Help */
export default function ScreenB40Help() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
          Help
        </h1>
      </div>
      <HelpLive />
      {urgentLine() && (
        <p className="muted" style={{ fontSize: "13px", marginTop: "12px", marginBottom: 16 }}>
          {urgentLine()}
        </p>
      )}
    </PhoneScreen>
  );
}

export const title = "Help";

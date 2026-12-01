import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { TipsLive } from "./parts/B38-tips-live";
import "./shop-ops.css";

/** B38 Tips */
export default function ScreenB38Tips() {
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
          Tips
        </h1>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        From your own orders. Nothing is changed unless you tap.
      </p>
      <TipsLive />
    </PhoneScreen>
  );
}

export const title = "Tips";

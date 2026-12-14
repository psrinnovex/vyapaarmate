import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { FssaiCard, GstCard } from "./parts/money-settings";

/** B43 Tax and licences */
export default function ScreenB43Tax() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{
            width: "44px",
            height: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: "-10px",
            color: "inherit",
          }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Tax and licences
        </p>
      </div>
      <GstCard />
      <FssaiCard />
    </PhoneScreen>
  );
}

export const title = "Tax and licences";

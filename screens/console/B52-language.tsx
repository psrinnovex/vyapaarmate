import Link from "@/ui/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { LangPicker } from "@/features/i18n/picker";

/** B52 Language */
export default function ScreenB52Language() {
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
          Language
        </p>
      </div>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        For this phone or computer. The screen changes as soon as you tap. Each staff member picks their own
      </p>
      <div style={{ marginTop: "16px" }}>
        <LangPicker />
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5" }}>
        Your menu stays as you wrote it. To show item names in your language too, write them that way in Menu and stock
      </div>
    </PhoneScreen>
  );
}

export const title = "Language";

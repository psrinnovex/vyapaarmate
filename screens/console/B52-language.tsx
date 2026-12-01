import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { ChoiceCards } from "@/screens/join/parts/form";
import { FormBoard } from "./parts/settings-form";

/** B52 Language */
export default function ScreenB52Language() {
  return (
    <FormBoard id="B52">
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
        For this phone&apos;s buttons and alerts. Each staff member picks their own.
      </p>
      <ChoiceCards
        name="language"
        label="Language for this phone"
        defaultValue="te"
        options={[
          { value: "en", title: <b>English</b> },
          { value: "te", title: <span className="sign" style={{ fontWeight: "700", fontSize: "18px" }}>తెలుగు</span>, sub: "Telugu" },
          { value: "kn", title: <span className="sign" style={{ fontWeight: "700", fontSize: "18px" }}>ಕನ್ನಡ</span>, sub: "Kannada" },
          { value: "hi", title: <span className="sign" style={{ fontWeight: "700", fontSize: "18px" }}>हिन्दी</span>, sub: "Hindi" }
        ]}
      />
      <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5" }}>
        Customer messages use the language each customer chose. Your menu stays as you wrote it.
      </div>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "Language";

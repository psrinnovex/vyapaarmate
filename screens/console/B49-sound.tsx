import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { ChoiceCards, SwitchField } from "@/screens/join/parts/form";
import { FormBoard } from "./parts/settings-form";
import { PlayRing, SoundboxAct } from "./parts/more-settings";

/** B49 Sound and alerts */
export default function ScreenB49Sound() {
  return (
    <FormBoard id="B49">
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
          Sound and alerts
        </p>
      </div>
      <p style={{ fontWeight: "700", marginTop: "10px" }}>New order ring</p>
      <ChoiceCards
        name="ring"
        label="New order ring"
        defaultValue="bell"
        firstMargin="8px"
        options={[
          { value: "bell", title: "Counter bell, loud", sub: "Repeats until someone looks" },
          { value: "chime", title: "Short chime", sub: "Once, then the order waits on screen" }
        ]}
      />
      <PlayRing />
      <p style={{ fontWeight: "700", marginTop: "16px" }}>Who gets rung</p>
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          padding: "12px 0",
          borderBottom: "1px solid #dfe3dc",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Owner</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Venkata
          </span>
        </span>
        <SwitchField name="owner" defaultOn label="Owner" />
      </div>
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          padding: "12px 0",
          borderBottom: "1px solid #dfe3dc",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Manager</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Srinivas
          </span>
        </span>
        <SwitchField name="manager" defaultOn label="Manager" />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Counter screen</b>
        </span>
        <SwitchField name="counterScreen" defaultOn label="Counter screen" />
      </div>
      <p style={{ fontWeight: "700", marginTop: "14px" }}>Soundbox</p>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Read payments aloud</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Telugu, only Cashfree-confirmed payments
          </span>
        </span>
        <SoundboxAct />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Backup WhatsApp if not seen in 2 minutes</b>
        </span>
        <SwitchField name="backupWhatsappIfNot" defaultOn label="Backup WhatsApp if not seen in 2 minutes" />
      </div>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "Sound and alerts";

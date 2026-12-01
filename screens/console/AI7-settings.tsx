import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { SwitchField } from "@/screens/join/parts/form";
import { FormBoard } from "./parts/settings-form";
import { MitraPick, SheetAct } from "./parts/more-settings";

/** AI7 AI settings and data */
export default function ScreenAi7Settings() {
  return (
    <FormBoard id="AI7">
    <PhoneScreen area="console" pad="48px 16px 0">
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
          href="/console/mitra/accuracy"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          AI settings
        </p>
        <span className="chip ink">Owner only</span>
      </div>
      <p style={{ fontWeight: "700", marginTop: "10px" }}>Morning plan</p>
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
        <MitraPick name="sendAt" label="Send at" title="When the morning plan comes" defaultValue="5:45 am, before you open" options={["5:15 am", "5:45 am, before you open", "6:15 am", "6:45 am", "The evening before, 9 pm"]} />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <MitraPick name="voice" label="Language and voice" title="Language and voice" defaultValue="Telugu, read aloud" options={["Telugu, read aloud", "Telugu, text only", "English, read aloud", "English, text only", "Hindi, read aloud", "Kannada, read aloud"]} />
      </div>
      <p style={{ fontWeight: "700", marginTop: "14px" }}>Tips to show</p>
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
          <b style={{ fontWeight: "600" }}>Prep and stock</b>
        </span>
        <SwitchField name="prepAndStock" defaultOn label="Prep and stock" />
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
          <b style={{ fontWeight: "600" }}>Staff by hour</b>
        </span>
        <SwitchField name="staffByHour" defaultOn label="Staff by hour" />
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
          <b style={{ fontWeight: "600" }}>Prices and combos</b>
        </span>
        <SwitchField name="pricesAndCombos" defaultOn label="Prices and combos" />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Regulars and offers</b>
        </span>
        <SwitchField name="regularsAndOffers" defaultOn label="Regulars and offers" />
      </div>
      <p style={{ fontWeight: "700", marginTop: "14px" }}>Your data</p>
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
          <b style={{ fontWeight: "600" }}>Use what similar shops share</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Totals from shops that opted in, 10 or more per total
          </span>
        </span>
        <SwitchField name="useWhatSimilarShops" defaultOn label="Use what similar shops share" />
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
          <b style={{ fontWeight: "600" }}>Share my totals to help similar shops</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Off unless you turn it on. Daily item totals only, never customers. Doesn&apos;t change your price.
          </span>
        </span>
        <SwitchField name="shareMyTotalsTo" label="Share my totals to help similar shops" />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Keep my voice recordings</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Off: we turn speech into text, then delete the audio
          </span>
        </span>
        <SwitchField name="keepMyVoiceRecordings" label="Keep my voice recordings" />
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "10px", fontSize: "14px", lineHeight: "1.5" }}>
        Mitra never changes prices, stock or messages by itself. Every tip waits for your tap.
      </div>
      <p style={{ fontSize: "14px", marginTop: "12px" }}>
        <SheetAct
          style={{ fontWeight: "600", color: "#c21f1f" }}
          title="Delete what Mitra learned?"
          body="Forecasts, tips and the regulars list start again from zero. Your orders, bills and customers stay. It takes about four weeks for forecasts to be useful again."
          confirm="Delete what it learned"
          danger
          done="Done. Mitra starts learning again from today's orders."
        >
          Delete what the AI learned about my shop
        </SheetAct>
      </p>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "AI settings and data";

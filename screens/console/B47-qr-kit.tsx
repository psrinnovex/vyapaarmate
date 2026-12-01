import { Qr, ConsoleMain } from "@/ui/vm";
import { CopyLink, PrintStandee, StatusImage } from "./parts/staff-qr";

/** B47 QR standee and share kit */
export default function ScreenB47QrKit() {
  return (
    <ConsoleMain style={{ padding: "20px 24px", background: "#fff", borderRadius: "18px 0 0 0" }}>
      <h1 className="d" style={{ fontSize: "32px" }}>
        QR and share kit
      </h1>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Everything that points customers to vyapaarmate.com/b/sri-sai-tiffins.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "28px", marginTop: "22px", alignItems: "flex-start" }}>
        <figure
          className="print-only"
          style={{
            flex: "0 0 248px",
            margin: "0",
            background: "#fff",
            border: "3px solid #000",
            borderRadius: "64px 64px 18px 18px",
            padding: "28px 24px 20px",
            textAlign: "center",
          }}
        >
          <p className="muted d" style={{ fontSize: "15px", fontWeight: "600", fontStretch: "100%" }}>
            Scan to order from
          </p>
          <p className="sign" style={{ fontSize: "20px", color: "#06702a", marginTop: "6px" }}>
            శ్రీ సాయి టిఫిన్స్
          </p>
          <p className="d" style={{ fontSize: "24px", marginTop: "2px" }}>
            Sri Sai Tiffins
          </p>
          <div style={{ width: "176px", height: "176px", margin: "14px auto 0" }}>
            <Qr kind="shop" />
          </div>
          <figcaption className="muted" style={{ fontSize: "13px", marginTop: "10px" }}>
            Order ahead. Pay by any UPI app.
          </figcaption>
        </figure>
        <div style={{ flex: "1 1 380px", display: "grid", gap: "12px" }}>
          <div className="card" style={{ padding: "14px 16px", display: "flex", gap: "14px", alignItems: "center" }}>
            <div style={{ flex: "1" }}>
              <p style={{ fontWeight: "700" }}>Counter standee</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                A5 PDF to print and fold, or order a printed acrylic standee at cost.
              </p>
            </div>
            <PrintStandee className="btn ink sm" what="Counter standee">
              Download PDF
            </PrintStandee>
          </div>
          <div className="card" style={{ padding: "14px 16px", display: "flex", gap: "14px", alignItems: "center" }}>
            <div style={{ flex: "1" }}>
              <p style={{ fontWeight: "700" }}>Wall poster</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                A4, with your signboard in English and Telugu.
              </p>
            </div>
            <PrintStandee className="btn out sm" what="Wall poster">
              Download PDF
            </PrintStandee>
          </div>
          <div className="card" style={{ padding: "14px 16px", display: "flex", gap: "14px", alignItems: "center" }}>
            <div style={{ flex: "1" }}>
              <p style={{ fontWeight: "700" }}>WhatsApp status image</p>
              <p className="muted" style={{ fontSize: "14px" }}>
                Today&apos;s specials with your link, sized for status.
              </p>
            </div>
            <StatusImage />
          </div>
          <div className="panel" style={{ padding: "14px 16px" }}>
            <p style={{ fontWeight: "700" }}>Your link</p>
            <p style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "8px" }}>
              <CopyLink />
            </p>
            <p className="hint" style={{ marginTop: "8px" }}>
              Opened 1,204 times this month, mostly from WhatsApp.
            </p>
          </div>
        </div>
      </div>
    </ConsoleMain>
  );
}

export const title = "QR standee and share kit";

import { SitePage } from "@/ui/vm";
import { LangChips } from "./parts/small";
import { LegalPage } from "./parts/legal";
import { COMPANY } from "@/features/site/company";

/** W16 Seller agreement (new) */
export default function ScreenW16SellerAgreement() {
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{fontSize: "clamp(38px, 6.5vw, 56px)"}}>Seller agreement</h1><p style={{fontSize: "19px", marginTop: "14px", maxWidth: "62ch"}}>The agreement between your shop and PSHR INNOVEX, including the data processing terms.</p><p className="muted" style={{fontSize: "14px", marginTop: "10px"}}>Last updated {COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.</p><LangChips />
          </>
        }
        sections={[
          {
            id: "s0",
            title: "What we provide",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Your shop page and link, the business app and counter screen, order and booking tools, WhatsApp updates on paid plans.</div></>
          },
          {
            id: "s1",
            title: "What you agree to",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Keep your licences valid (FSSAI for food, medical registration for clinics), show true prices and veg marks, and confirm payments honestly.</div></>
          },
          {
            id: "s2",
            title: "Fees",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Your plan&apos;s monthly or yearly fee plus GST. 0% commission on orders. For each order or booking a customer makes through VyapaarMate that is completed (handed over, served or paid), a fee of ₹10 to you and a handling fee of ₹5 to the customer, shown on the customer&apos;s bill and collected by you with the order; both come out of your prepaid VyapaarMate balance, GST included. No fee is taken for counter bills, cancelled, not-collected or refunded orders. When the balance cannot cover your open orders, new online orders pause until you top up; counter billing keeps working. We give 30 days&apos; notice before changing these fees. Third-party costs like WhatsApp are shown before you use them.</div></>
          },
          {
            id: "s3",
            title: "Your customers' data",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>You decide why it&apos;s collected; we process it only for you, keep it secure, help with requests, and tell you about any breach without delay.</div></>
          },
          {
            id: "s4",
            title: "Listing rules",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>No misleading claims, no items you can&apos;t legally sell, no other shop&apos;s photos. Your pin must be where your shop is. Customers find your shop in VyapaarMate search only within the reach you choose, up to 15 km from your pin; your own link and QR work from anywhere. We check the pin before listing, and moving it more than 3 km goes through our team.</div></>
          },
          {
            id: "s5",
            title: "Suspension",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>We may pause ordering if a licence expires or after repeated complaints, with notice and a reason.</div></>
          },
          {
            id: "s6",
            title: "Ending",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Cancel any time. We keep bills only as long as tax law requires.</div></>
          }
        ]}
      />
    </SitePage>
  );
}


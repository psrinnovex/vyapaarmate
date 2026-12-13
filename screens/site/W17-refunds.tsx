import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";
import { LangChips } from "./parts/small";
import { LegalPage } from "./parts/legal";
import { COMPANY } from "@/features/site/company";

/** W17 Refunds and cancellations (new) */
export default function ScreenW17Refunds() {
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{fontSize: "clamp(38px, 6.5vw, 56px)"}}>Refunds and cancellations</h1><p style={{fontSize: "19px", marginTop: "14px", maxWidth: "62ch"}}>Who refunds you, how, and how long it usually takes.</p><p className="muted" style={{fontSize: "14px", marginTop: "10px"}}>Last updated {COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.</p><LangChips />
          </>
        }
        sections={[
          {
            id: "s0",
            title: "Who refunds",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>The shop, because your money went to the shop. We make sure you&apos;re told on WhatsApp and in the app.</div></>
          },
          {
            id: "s1",
            title: "When you can cancel",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Orders: free until the shop accepts; unpaid orders can still be cancelled after that, counted as a late cancel. Bookings: free until two hours before. Clinics: any time. When a paid order is cancelled, the whole amount comes back, the ₹5 handling fee too.</div></>
          },
          {
            id: "s2",
            title: "How the money comes back",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>UPI payments go back to the same UPI account. Card or netbanking through a shop&apos;s Cashfree account goes back to the card or bank; banks can take a few working days.</div></>
          },
          {
            id: "s3",
            title: "If something goes wrong",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Use Report a problem on the order, or raise a{" "}<Link href="/complaints">complaint</Link>. We acknowledge within 48 hours.</div></>
          }
        ]}
      />
    </SitePage>
  );
}


import { SitePage } from "@/ui/vm";
import { LangChips } from "./parts/small";
import { LegalPage } from "./parts/legal";
import { COMPANY } from "@/features/site/company";
import { courtsSentence } from "@/features/company";

/** W15 Terms of service */
export default function ScreenW15Terms() {
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{fontSize: "clamp(38px, 6.5vw, 56px)"}}>Terms of service</h1><p style={{fontSize: "19px", marginTop: "14px", maxWidth: "62ch"}}>The rules for using VyapaarMate as a customer or as a shop.</p><p className="muted" style={{fontSize: "14px", marginTop: "10px"}}>Last updated {COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.</p><LangChips />
          </>
        }
        sections={[
          {
            id: "s0",
            title: "Who these terms are with",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>PSHR INNOVEX PRIVATE LIMITED, India. Shops sell to you directly; we provide the software.</div></>
          },
          {
            id: "s1",
            title: "Using VyapaarMate",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>You must be 18 or older to make an account, give true details, and not misuse the service.</div></>
          },
          {
            id: "s2",
            title: "Orders and payments",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Prices and items are set by the shop. You pay the shop directly by UPI, through the shop&apos;s own payment account, or at the counter. Each order or booking you make through VyapaarMate carries a handling fee of ₹5 for VyapaarMate, shown before you order and on your bill; the shop collects it with your order, and it is not charged if the order is cancelled or refunded. Paying at the counter needs a verified phone number. If two orders you were to pay for at the counter are not collected within 90 days, you pay by UPI when ordering for a while, at every shop; you can always tell us you did collect one. Clinics never hold a missed appointment against you.</div></>
          },
          {
            id: "s3",
            title: "Cancellations",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>You can cancel an order free until the shop accepts it. After that, an order you haven&apos;t paid for can still be cancelled from its page; it counts as a late cancel (two count as one missed order). Paid orders are changed by calling the shop. Bookings can be cancelled free until two hours before; clinic appointments at any time.</div></>
          },
          {
            id: "s4",
            title: "What we're not responsible for",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>The food, service or care a shop provides. We help you raise a complaint and follow it up.</div></>
          },
          {
            id: "s5",
            title: "Ending your account",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Delete it any time from the app or the website.</div></>
          },
          {
            id: "s6",
            title: "Disputes",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Indian law applies. {courtsSentence()}</div></>
          }
        ]}
      />
    </SitePage>
  );
}


import { SitePage } from "@/ui/vm";
import { LangChips } from "./parts/small";
import { LegalPage } from "./parts/legal";
import { COMPANY, writeTo } from "@/features/site/company";

/** W14 Privacy notice */
export default function ScreenW14Privacy() {
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{fontSize: "clamp(38px, 6.5vw, 56px)"}}>Privacy notice</h1><p style={{fontSize: "19px", marginTop: "14px", maxWidth: "62ch"}}>What VyapaarMate keeps about you, why, and how to use your rights under the Digital Personal Data Protection Act, 2023.</p><p className="muted" style={{fontSize: "14px", marginTop: "10px"}}>Last updated {COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.</p><LangChips />
          </>
        }
        sections={[
          {
            id: "s0",
            title: "Who we are",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>PSHR INNOVEX PRIVATE LIMITED runs VyapaarMate. {writeTo() ? <>Contact our grievance officer at {writeTo()}.</> : <>Contact our grievance officer through the <a href="/complaints">complaints page</a>.</>}</div></>
          },
          {
            id: "s1",
            title: "What we collect",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}><ul><li>Your name and phone number, and email if you give it</li><li>Orders, bookings and receipts from the shops you use</li><li>Consent choices and when you made them</li><li>Device and sign-in details to keep your account safe</li></ul>We never collect UPI PINs, card numbers or health details.</div></>
          },
          {
            id: "s2",
            title: "Why we use it",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>To place and track your orders, send updates you agreed to, keep receipts, prevent fraud and meet legal duties.</div></>
          },
          {
            id: "s3",
            title: "Shops and us",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>For your orders, each shop decides what it needs and we process it for them. For your VyapaarMate account, we decide.</div></>
          },
          {
            id: "s4",
            title: "Your rights",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Ask for a summary of your data, correct it, delete it, or name someone to act for you. Use the app or write to {writeTo() ?? <a href="/contact">us</a>}.</div></>
          },
          {
            id: "s5",
            title: "Withdrawing consent",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Turn off updates or offers for any shop in Privacy and consent. It takes effect from the next message.</div></>
          },
          {
            id: "s6",
            title: "Complaints",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Write to our grievance officer. If you&apos;re not satisfied, you can go to the Data Protection Board of India.</div></>
          }
        ]}
      />
    </SitePage>
  );
}


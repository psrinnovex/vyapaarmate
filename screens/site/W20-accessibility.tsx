import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";
import { LangChips } from "./parts/small";
import { LegalPage } from "./parts/legal";
import { COMPANY, writeTo } from "@/features/site/company";

/** W20 Accessibility statement (new) */
export default function ScreenW20Accessibility() {
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{fontSize: "clamp(38px, 6.5vw, 56px)"}}>Accessibility</h1><p style={{fontSize: "19px", marginTop: "14px", maxWidth: "62ch"}}>We want everyone to be able to order, book and run a shop with VyapaarMate.</p><p className="muted" style={{fontSize: "14px", marginTop: "10px"}}>Last updated {COMPANY.legalUpdated}. Version for review, to be checked by a lawyer before launch.</p><LangChips />
          </>
        }
        sections={[
          {
            id: "s0",
            title: "Our goal",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>Meet WCAG 2.1 level AA on the website and both apps.</div></>
          },
          {
            id: "s1",
            title: "What works today",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}><ul><li>Screen readers on Android and in Chrome</li><li>Text that grows with your phone&apos;s font size</li><li>Big tap targets, and colour is never the only signal</li><li>Four languages</li></ul></div></>
          },
          {
            id: "s2",
            title: "Known gaps",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>The kitchen screen&apos;s timers don&apos;t speak yet. Some charts in Reports need text summaries. Fixes are planned.</div></>
          },
          {
            id: "s3",
            title: "Tell us about a barrier",
            body: <><div style={{fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch"}}>{writeTo() && <>Write to {writeTo()} or{" "}</>}<Link href="/help">{writeTo() ? "chat with support" : "Chat with support"}</Link>. We reply within 2 working days.</div></>
          }
        ]}
      />
    </SitePage>
  );
}


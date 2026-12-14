import { SitePage } from "@/ui/vm";
import { legalText, type LegalDoc } from "@/features/legal";
import { COMPANY } from "@/features/site/company";
import { LegalPage } from "./legal";
import { LangChips } from "./small";

const text = { fontSize: "17px", lineHeight: "1.6", marginTop: "10px", maxWidth: "70ch" } as const;

/** A legal page whose words come from features/legal.ts, the same words the phone apps show. */
export function LegalDocPage({ doc }: { doc: LegalDoc }) {
  const page = legalText(doc);
  return (
    <SitePage>
      <LegalPage
        head={
          <>
            <h1 className="d" style={{ fontSize: "clamp(38px, 6.5vw, 56px)" }}>
              {page.title}
            </h1>
            <p style={{ fontSize: "19px", marginTop: "14px", maxWidth: "62ch" }}>{page.lead}</p>
            <p className="muted" style={{ fontSize: "14px", marginTop: "10px" }}>
              Last updated {COMPANY.legalUpdated}
            </p>
            <LangChips />
          </>
        }
        sections={page.sections.map((s) => ({
          id: s.id,
          title: s.heading,
          body: (
            <>
              {s.paras.map((p) => (
                <p key={p} style={text}>
                  {p}
                </p>
              ))}
              {s.list && s.list.length > 0 && (
                <ul style={{ ...text, paddingLeft: "20px" }}>
                  {s.list.map((item) => (
                    <li key={item} style={{ marginTop: "6px" }}>
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              {s.after?.map((p) => (
                <p key={p} style={text}>
                  {p}
                </p>
              ))}
            </>
          )
        }))}
      />
    </SitePage>
  );
}

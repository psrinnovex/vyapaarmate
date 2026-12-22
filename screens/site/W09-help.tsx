import { WhenOpen } from "@/features/launch-live";
import Link from "@/ui/link";
import { SitePage } from "@/ui/vm";
import { HelpSearch } from "./parts/help-search";

/** W09 Help centre: search filters the answers; topics open their first article. */
export default function ScreenW09Help() {
  return (
    <SitePage>
      <HelpSearch />
      <section>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "24px 24px 96px" }}>
          <div className="night" style={{ borderRadius: 18, padding: 24, display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
            <span style={{ flex: "1 1 400px" }}>
              <b className="d" style={{ fontSize: 26 }}>
                Still stuck?
              </b>
              <br />
              <span style={{ color: "#a6ada3" }}>
                <WhenOpen before="Write to us in Telugu, Kannada, Hindi or English. A person replies.">Chat in Telugu, Kannada, Hindi or English. A person joins when you ask.</WhenOpen>
              </span>
            </span>
            <WhenOpen
              before={
                <Link className="btn signal lg" href="/contact">
                  Write to us
                </Link>
              }
            >
              <Link className="btn signal lg" href="/me/help">
                Chat with support
              </Link>
            </WhenOpen>
            <Link className="btn night lg" href="/complaints">
              Raise a ticket
            </Link>
          </div>
        </div>
      </section>
    </SitePage>
  );
}

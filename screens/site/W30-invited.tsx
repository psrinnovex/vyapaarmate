import Link from "@/ui/link";
import { Icon, SitePage, type IconName } from "@/ui/vm";
import { InviteCheck, InvitedOnly } from "./parts/invite-check";

const WAYS: { href: string; icon: IconName; name: string; note: string }[] = [
  { href: "/console/sign-in", icon: "store", name: "Sign in to your shop", note: "For owners and staff of a shop that is set up" },
  { href: "/join?invited=1", icon: "plus", name: "Register your shop", note: "Set it up before we open, with our help" },
  { href: "/signin", icon: "user", name: "Sign in as a customer", note: "Order and book from the shops trying it with us" }
];

const head = { fontSize: "clamp(40px, 7vw, 64px)" };

/** W30 Invited: the way in before launch, for the people the team let in (Settings, Launch). First who they are, then where to. */
export default function ScreenW30Invited() {
  return (
    <SitePage>
      <section style={{ maxWidth: 760, margin: "0 auto", padding: "64px 24px 96px", minHeight: 560 }}>
        <InvitedOnly
          ask={
            <>
              <h1 className="d" style={head}>
                Invited to try it early?
              </h1>
              <p style={{ fontSize: 19, marginTop: 14, marginBottom: 28, maxWidth: "60ch" }}>VyapaarMate isn&apos;t open yet. If our team invited you, start with the mobile number or email you gave them.</p>
              <InviteCheck />
              <p style={{ fontSize: 16, marginTop: 24 }}>
                Not invited yet?{" "}
                <Link href="/pre-register" style={{ fontWeight: 600 }}>
                  Pre-register
                </Link>
              </p>
            </>
          }
        >
          <h1 className="d" style={head}>
            You are on the list
          </h1>
          <p style={{ fontSize: 19, marginTop: 14, maxWidth: "60ch" }}>Use the same mobile number or email. We send a code to check it is yours.</p>
          <div style={{ display: "grid", gap: 12, marginTop: 28 }}>
            {WAYS.map((way) => (
              <Link key={way.href} className="card s-way" href={way.href}>
                <span className="s-way-icon">
                  <Icon name={way.icon} size={24} />
                </span>
                <span>
                  <b className="d" style={{ fontSize: 22 }}>
                    {way.name}
                  </b>
                  <span className="muted" style={{ display: "block", fontSize: 15, marginTop: 4 }}>
                    {way.note}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </InvitedOnly>
      </section>
    </SitePage>
  );
}

"use client";

import Link, { useRouter } from "@/ui/link";
import { useEffect, useState, type ReactNode } from "react";
import { SyncProvider, useNow, useWorld } from "@/features/sync/react";
import { Act, Icon, PhoneScreen, toast } from "@/ui/vm";
import { CHECKS, istDate, istTime } from "./checks";
import { FieldError, FormProvider, TickField } from "./form";
import { isFoodKind, joinStore, legalNameOf, registerShop, slugOf, teamReview, TitleHead, upiNameOf, useJoinForm, useStepNav, withShop, type JoinData } from "./join";
import { syncMode } from "@/features/sync/runtime";
import { becomeOwnerOf, useAccount } from "@/features/sync/account";

const DEMO_NOTE = "The FSSAI photo is blurry, and the legal name must match the PAN.";

/** B09: every agreement is ticked by the owner before the details go to the team. */
export function AgreementsStep() {
  const { form } = useJoinForm();
  const go = useStepNav();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy || !form.validateAll()) return;
    const d = joinStore.get();
    // Answers saved by an older version could lack the shop's mobile: B03 asks for it.
    if (!d.shopId && CHECKS.mobile(d.phone)) {
      toast("Add your shop's mobile number first", { tone: "bad" });
      go("/join/shop", true);
      return;
    }
    setBusy(true);
    let shopId = d.shopId;
    if (!shopId) {
      const result = registerShop(d);
      if (!result.ok) {
        setBusy(false);
        toast(result.error, { tone: "bad", ms: 6000 });
        return;
      }
      // Real data: the server can still refuse (more businesses than the plan covers, registrations
      // paused), so the owner stays here and sees why. No answer yet (offline): it is sent later.
      if (syncMode() === "remote") {
        const answer = await Promise.race([result.saved, new Promise<null>((done) => window.setTimeout(() => done(null), 20_000))]);
        if (answer && !answer.ok) {
          setBusy(false);
          toast(answer.error, { tone: "bad", ms: 8000 });
          return;
        }
      }
      shopId = result.shopId;
    }
    joinStore.set({ shopId, submittedAt: Date.now(), review: "waiting", reviewNote: "" });
    if (syncMode() === "remote") {
      // A paid plan chosen at sign-up is paid now that the business exists (B08), then B10.
      const paid = d.payAfterRegister ? `/join/pay?plan=${d.payPlan}` : null;
      void becomeOwnerOf(shopId).finally(() => go(paid ?? "/join/waiting"));
      return;
    }
    window.setTimeout(() => go("/join/waiting"), 350);
  };
  const card = (name: string, title: string, sub: string, href: string) => (
    <div className="card" style={{ padding: "12px 14px", marginTop: "10px" }}>
      <TickField name={name} required={`Tick the ${title} to send your shop for approval.`}>
        <span>
          <b>{title}</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            {sub}
          </span>
        </span>
      </TickField>
      <Link style={{ display: "inline-block", margin: "6px 0 0 32px", fontWeight: "600", fontSize: "14px" }} href={href} transitionTypes={["nav-forward"]}>
        Read it
      </Link>
    </div>
  );
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="48px 18px 0"
        bottom={
          <div style={{ display: "grid", gap: "8px" }}>
            <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%" }} data-submit onClick={() => void submit()}>
              Send for approval
            </button>
            <p className="muted" style={{ fontSize: "13px", textAlign: "center" }}>
              We usually check within one working day.
            </p>
          </div>
        }
      >
        <TitleHead back="/join/plan" title="Agreements" step={8} />
        <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
          Tick each one yourself.
        </p>
        {card("agreeSeller", "Seller agreement", "What we do, what you do, fees, ending the agreement", "/seller-agreement")}
        {card("agreeData", "Data processing terms", "Your customers' data is yours; we only process it for you", "/seller-agreement#s6")}
        {card("agreePrivacy", "Privacy notice", "What we keep about you as an owner", "/privacy")}
        <TickField name="agreeTrue" required="Confirm this to send your details." style={{ marginTop: "16px" }}>
          <span>The details I gave are true, and I&apos;m 18 or older</span>
        </TickField>
      </PhoneScreen>
    </FormProvider>
  );
}

/** Keeps the join answers in step with the team's decision in the demo world. */
function useTeamDecision() {
  const d = joinStore.use();
  const world = useWorld();
  const shop = d.shopId ? world.shops[d.shopId] : undefined;
  const status = shop?.status ?? null;
  useEffect(() => {
    // Only a new decision counts. A device that hasn't caught up yet may still say PENDING; that
    // must not undo the decision we already know about, or replay it after the owner sends again.
    if ((status !== "APPROVED" && status !== "REJECTED") || status === d.worldStatus) return;
    const cur = joinStore.get();
    if (status === "APPROVED") joinStore.set({ worldStatus: status, review: "approved", reviewAt: Date.now() });
    else joinStore.set({ worldStatus: status, review: "changes", reviewAt: Date.now(), reviewNote: shop?.reviewNote ?? "", reviewSnap: { legalName: legalNameOf(cur), doc: (isFoodKind(cur.kind) ? cur.docs.fssai : cur.docs.pan)?.at ?? 0 } });
  }, [status, d.worldStatus, shop?.reviewNote]);
  return d;
}

function Dot({ state }: { state: "done" | "now" | "todo" }) {
  if (state === "done")
    return (
      <span style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#06702a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: "0" }}>
        <Icon name="check" size={14} />
      </span>
    );
  if (state === "now") return <span className="pulse-dot" style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#1ec926", boxShadow: "0 0 0 5px rgba(30,201,38,.2)", flexShrink: "0" }}></span>;
  return <span style={{ width: "26px", height: "26px", borderRadius: "50%", border: "2px solid #c4cbc1", flexShrink: "0" }}></span>;
}

function Stage({ state, title, sub, last }: { state: "done" | "now" | "todo"; title: string; sub: ReactNode; last?: boolean }) {
  return (
    <li style={{ display: "flex", gap: "14px", paddingBottom: last ? undefined : "16px" }}>
      <Dot state={state} />
      <span>
        <b>{title}</b>
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {sub}
        </span>
      </span>
    </li>
  );
}

function docsList(d: JoinData) {
  const parts = ["PAN"];
  if (d.kind !== "clinic" && d.gst !== "none") parts.push("GSTIN");
  if (isFoodKind(d.kind)) parts.push("FSSAI licence");
  if (d.kind === "clinic" && d.clinicReg) parts.push("clinic registration");
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

function WaitingInner() {
  const d = useTeamDecision();
  // An owner of other businesses can open them while this one waits.
  const { account } = useAccount();
  const router = useRouter();
  const [asking, setAsking] = useState<"approve" | "changes" | null>(null);
  const approved = d.review === "approved";
  const changes = d.review === "changes";
  const slug = slugOf(d.shopName);
  const demo = async (decision: "approve" | "changes") => {
    setAsking(decision);
    if (d.shopId) await teamReview(d.shopId, decision === "approve" ? "APPROVED" : "REJECTED", decision === "changes" ? DEMO_NOTE : undefined);
    const cur = joinStore.get();
    if (decision === "approve") {
      joinStore.set({ review: "approved", reviewAt: Date.now(), worldStatus: d.shopId ? "APPROVED" : cur.worldStatus });
      toast("Approved by the VyapaarMate team", { tone: "ok" });
    } else {
      joinStore.set({ review: "changes", reviewAt: Date.now(), reviewNote: DEMO_NOTE, worldStatus: d.shopId ? "REJECTED" : cur.worldStatus, reviewSnap: { legalName: legalNameOf(cur), doc: (isFoodKind(cur.kind) ? cur.docs.fssai : cur.docs.pan)?.at ?? 0 } });
      router.push("/join/changes", { transitionTypes: ["nav-forward"] });
    }
    setAsking(null);
  };
  const sentAt = d.submittedAt;
  const now = useNow(60_000);
  return (
    <PhoneScreen
      area="join"
      pad="64px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "4px" }}>
          {approved && (
            <Link className="btn signal lg" href="/join/ready" transitionTypes={["nav-forward"]} data-submit>
              Get your counter ready
            </Link>
          )}
          {changes && (
            <Link className="btn signal lg" href="/join/changes" transitionTypes={["nav-forward"]} data-submit>
              See what to fix
            </Link>
          )}
          {!approved && (
            <Link className="btn out" href="/join/shop" transitionTypes={["nav-forward"]}>
              Edit my details
            </Link>
          )}
          <Link className="btn ghost" href="/console/help" transitionTypes={["nav-forward"]}>
            Chat with us
          </Link>
        </div>
      }
    >
      <span key={d.review} className={`chip ${approved ? "ok" : changes ? "bad" : "wait"} arrive`} style={{ height: "32px" }} aria-live="polite">
        {approved ? (
          <>
            <Icon name="check" size={16} />
            Approved
          </>
        ) : changes ? (
          "Needs changes"
        ) : (
          "Waiting for approval"
        )}
      </span>
      <h1 className="d" style={{ fontSize: "36px", marginTop: "16px" }}>
        {approved ? "Your shop is approved" : changes ? "A few things to fix" : "We are checking your shop"}
      </h1>
      <p style={{ fontSize: "16px", marginTop: "10px" }}>
        {approved
          ? "Your link is live. Set up the counter and share it."
          : changes
            ? "The team looked at your details and needs a couple of changes before your link goes live."
            : "Usually within one working day. You will get an email and a WhatsApp message when it is done."}
      </p>
      <ol style={{ listStyle: "none", padding: "0", margin: "24px 0 0", display: "grid", gap: "0" }}>
        <Stage state="done" title="Details sent" sub={sentAt ? `${now && istDate(sentAt) === istDate(now) ? "Today" : istDate(sentAt)}, ${istTime(sentAt)}` : "Today"} />
        <Stage state="done" title="UPI ID checked" sub={`₹1 test payment matched the name ${upiNameOf(d).replace(/\b(\w)(\w*)/g, (_, a: string, b: string) => a + b.toLowerCase())}`} />
        <Stage state={approved ? "done" : changes ? "todo" : "now"} title="Documents and licences" sub={changes ? "Needs changes: see what to fix" : approved ? "Checked" : `${docsList(d)} being checked`} />
        <Stage state={approved ? "done" : "todo"} title="Your link goes live" sub={`vyapaarmate.com/b/${slug}`} last />
      </ol>
      {!approved && (
        <div className="panel" style={{ padding: "14px 16px", marginTop: "22px" }}>
          <p style={{ fontWeight: "600" }}>Meanwhile, set up your menu</p>
          <p style={{ fontSize: "14px", marginTop: "4px" }}>Nothing is public until you are approved</p>
          <Link className="btn ink sm" style={{ marginTop: "10px" }} href="/join/menu" transitionTypes={["nav-forward"]}>
            Add menu items
          </Link>
        </div>
      )}
      {syncMode() === "remote" && account?.role === "owner" && (
        <Link className="btn out sm" style={{ marginTop: "16px" }} href="/console/businesses" transitionTypes={["nav-forward"]}>
          Your businesses
        </Link>
      )}
      {!approved && !changes && syncMode() !== "remote" && (
        <p className="muted" style={{ fontSize: "13px", marginTop: "14px" }}>
          Demo: play the team here and{" "}
          <Act style={{ fontWeight: 600 }} onClick={() => !asking && void demo("approve")} aria-busy={asking === "approve"}>
            approve it
          </Act>{" "}
          or{" "}
          <Act style={{ fontWeight: 600 }} onClick={() => !asking && void demo("changes")} aria-busy={asking === "changes"}>
            ask for changes
          </Act>
        </p>
      )}
    </PhoneScreen>
  );
}

/** B10: the team's checks, live from the demo world. */
export function WaitingStep() {
  return (
    <SyncProvider device="join:web">
      <WaitingInner />
    </SyncProvider>
  );
}

interface FixItem {
  key: string;
  title: string;
  note: string;
  href: string | null;
  fixed: boolean;
}

function fixItems(d: JoinData): FixItem[] {
  const snap = d.reviewSnap ?? { legalName: legalNameOf(d), doc: -1 };
  const food = isFoodKind(d.kind);
  const doc = food ? d.docs.fssai : d.docs.pan;
  const items: FixItem[] = [];
  if (d.reviewNote && d.reviewNote !== DEMO_NOTE) items.push({ key: "note", title: "Note from the team", note: d.reviewNote, href: "/join/shop", fixed: false });
  items.push({
    key: "doc",
    title: food ? "FSSAI registration" : "PAN card",
    note: food ? "The photo is blurry; we can't read the number or expiry date. Please add a clear photo or the PDF." : "The photo is blurry; we can't read the number. Please add a clear photo or the PDF.",
    href: "/join/documents",
    fixed: !!doc && doc.at > snap.doc && snap.doc >= 0
  });
  items.push({
    key: "legal",
    title: "Legal name",
    note: d.owner.trim() === "Venkata Ramana" ? 'The name on PAN is "Venkata Ramana Kolli". Use that, with the shop name after it.' : "The name doesn't match your PAN. Use it exactly as on PAN, with the shop name after it.",
    href: d.kind === "clinic" ? "/join/legal/clinic" : "/join/legal",
    fixed: legalNameOf(d) !== snap.legalName
  });
  return items;
}

/** After "Send again": back to waiting, and any next decision from the team counts as new. */
function markSentAgain() {
  joinStore.set({ review: "waiting", submittedAt: Date.now(), reviewSnap: null, worldStatus: null });
}

/** B11: what the team asked for; each item turns Fixed once its answer changes. */
export function ChangesStep() {
  const d = joinStore.use();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const items = fixItems(d);
  const open = items.filter((i) => !i.fixed && i.key !== "note");
  const title = open.length === 0 ? "All fixed" : open.length === 1 ? "1 thing to fix" : `${open.length} things to fix`;
  const send = async () => {
    if (open.length) {
      setError(`Fix the ${open.length === 1 ? "item" : `${open.length} items`} marked Needs change first.`);
      return;
    }
    // Real data: the shop goes back into the team's review list (with the corrected legal name).
    if (syncMode() === "remote" && d.shopId) {
      const shopId = d.shopId;
      const legalName = d.reviewSnap && legalNameOf(d) !== d.reviewSnap.legalName ? legalNameOf(d) : undefined;
      const sent = await withShop("join:web", shopId, (client) => {
        const result = client.mutate("shop.resubmit", legalName ? { shopId, legalName } : { shopId });
        if (!result.ok) setError(result.error);
        return result.ok;
      });
      if (!sent) return;
    }
    markSentAgain();
    toast("Sent again. We'll check it within one working day.", { tone: "ok" });
    router.push("/join/waiting", { transitionTypes: ["nav-forward"] });
  };
  const at = d.reviewAt;
  return (
    <PhoneScreen
      area="join"
      pad="48px 18px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          {error && <FieldError>{error}</FieldError>}
          <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={() => void send()}>
            Send again
          </button>
          <p className="muted" style={{ fontSize: "13px", textAlign: "center" }}>
            Questions?{" "}
            <Link style={{ fontWeight: "600" }} href="/console/help" transitionTypes={["nav-forward"]}>
              Chat with us
            </Link>
          </p>
        </div>
      }
    >
      <TitleHead back="/join/waiting" title={title} />
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        Checked by the VyapaarMate team, {at ? `${istDate(at).replace(/ \d{4}$/, "")}, ${istTime(at)}` : "26 Nov, 4:10 pm"}
      </p>
      {items.map((it) => (
        <div key={it.key} className={it.fixed ? "card" : "slip"} style={{ padding: "12px 14px", marginTop: "10px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
            <b>{it.title}</b>
            {it.key === "note" ? <span className="chip new">From the team</span> : <span key={String(it.fixed)} className={`chip ${it.fixed ? "ok" : "bad"} arrive`}>{it.fixed ? "Fixed" : "Needs change"}</span>}
          </p>
          <p style={{ fontSize: "14px", marginTop: "4px", lineHeight: "1.4" }}>
            <span className="muted">Reviewer:</span> {it.note}
          </p>
          {!it.fixed && it.href && (
            <Link className="btn out sm" style={{ marginTop: "10px" }} href={it.href} transitionTypes={["nav-forward"]}>
              Fix this
            </Link>
          )}
        </div>
      ))}
      <div className="card" style={{ padding: "12px 14px", marginTop: "10px" }}>
        <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b>Business UPI ID</b>
          <span className="chip ok">Fixed</span>
        </p>
        <p style={{ fontSize: "14px", marginTop: "4px", lineHeight: "1.4" }}>
          <span className="muted">Reviewer:</span> Matches the PAN name. Thanks.
        </p>
      </div>
    </PhoneScreen>
  );
}

const WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "All seven"];
const TASKS: { key: string; label: string; action: string; href: string }[] = [
  { key: "menu", label: "Add your menu", action: "Add", href: "/join/menu" },
  { key: "hours", label: "Set your hours", action: "Set", href: "/console/settings" },
  { key: "upi", label: "Check your UPI ID", action: "Check", href: "/console/settings/bank" },
  { key: "whatsapp", label: "Connect WhatsApp updates", action: "Connect", href: "/console/settings/whatsapp" },
  { key: "qr", label: "Print your QR standee", action: "Print", href: "/console/qr" },
  { key: "staff", label: "Invite your staff", action: "Invite", href: "/console/staff" },
  { key: "test", label: "Place a test order", action: "Try it", href: "/s/sri-sai-tiffins" }
];

/** B12: the checklist after approval; each task can be done or ticked off by hand. */
export function ReadyStep() {
  const d = joinStore.use();
  const router = useRouter();
  const done = (key: string) => !!d.ready[key] || (key === "menu" && d.menuAdded > 0);
  const count = TASKS.filter((t) => done(t.key)).length;
  const link = `vyapaarmate.com/b/${slugOf(d.shopName)}`;
  const mark = (key: string, on: boolean) => joinStore.set((cur) => ({ ready: { ...cur.ready, [key]: on } }));
  const share = async () => {
    const url = `https://${link}`;
    try {
      if (navigator.share) await navigator.share({ title: d.shopName, text: `Order from ${d.shopName}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied. Paste it in a WhatsApp chat or status.", { tone: "ok" });
      }
    } catch {
      toast(`Your link: ${link}`, { tone: "info" });
    }
    router.push("/console", { transitionTypes: ["nav-forward"] });
  };
  return (
    <PhoneScreen
      area="join"
      pad="56px 20px 0"
      bottom={
        <button type="button" className="btn signal lg" onClick={() => void share()}>
          <Icon name="share" size={20} />
          Share your link on WhatsApp
        </button>
      }
    >
      <span className="chip ok" style={{ height: "32px" }}>
        <Icon name="check" size={16} />
        Approved
      </span>
      <h1 className="d" style={{ fontSize: "36px", marginTop: "14px" }}>
        Get your counter ready
      </h1>
      <p style={{ fontSize: "15px", marginTop: "8px" }} aria-live="polite">
        {WORDS[count]} of seven done. Your link is live: <b>{link}</b>
      </p>
      <div style={{ height: "8px", borderRadius: "4px", background: "#f2f4f0", marginTop: "14px" }} role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={7} aria-valuenow={count}>
        <div style={{ width: `${Math.round((count / 7) * 100)}%`, height: "100%", borderRadius: "4px", background: "#1ec926", transition: "width var(--t4) var(--ease)" }}></div>
      </div>
      <div style={{ marginTop: "12px" }}>
        {TASKS.map((t, i) => {
          const on = done(t.key);
          return (
            <p key={t.key} style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: i < TASKS.length - 1 ? "1px solid #dfe3dc" : undefined, color: on ? "#5b6259" : undefined }}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={on ? `${t.label}: done. Mark as not done` : `${t.label}: mark as done`}
                onClick={() => mark(t.key, !on)}
                style={{ width: "24px", height: "24px", borderRadius: "50%", background: on ? "#06702a" : "transparent", border: on ? "0" : "2px solid #000", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, padding: 0, transition: "background-color var(--t2) var(--ease)" }}
              >
                {on && <Icon name="check" size={14} />}
              </button>
              <span style={{ flex: "1", textDecoration: on ? "line-through" : undefined, fontWeight: on ? undefined : "600" }}>{t.label}</span>
              {!on && (
                <Link className="btn out sm" href={t.href} transitionTypes={["nav-forward"]} onClick={() => mark(t.key, true)}>
                  {t.action}
                </Link>
              )}
            </p>
          );
        })}
      </div>
    </PhoneScreen>
  );
}

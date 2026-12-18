"use client";

import "@/screens/join/parts/forms.css";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { roleTone } from "@/features/roles";
import { api } from "@/features/sync/account";
import { syncMode } from "@/features/sync/runtime";
import { Act, Icon, Inp, Sheet, toast, useShortcuts } from "@/ui/vm";
import { cleanMobile } from "@/screens/join/parts/checks";
import { Field, FormProvider, SelectField, useLocalForm } from "@/screens/join/parts/form";
import { settingsStore } from "./settings-form";

// ---------- B46 staff ----------

interface Person {
  id: string;
  name: string;
  contact: string;
  role: string;
  uses: string;
  last: string;
}

const PEOPLE: Person[] = [
  { id: "owner", name: "Venkata Ramana", contact: "+91 98490 12345", role: "Owner", uses: "Phone app, console", last: "Now" },
  { id: "srinivas", name: "Srinivas", contact: "+91 99887 66554", role: "Manager", uses: "Phone app", last: "Today 9:02 am" },
  { id: "lakshmi", name: "Lakshmi", contact: "PIN on counter screen", role: "Cashier", uses: "Counter screen", last: "Today 12:41 pm" },
  { id: "ravi", name: "Ravi", contact: "+91 90000 11122", role: "Service staff", uses: "Phone app", last: "Yesterday" },
  { id: "kitchen", name: "Kitchen tablet", contact: "Paired 2 Nov", role: "Kitchen", uses: "Wall tablet", last: "Now" }
];
const ROLES = ["Manager", "Cashier", "Receptionist", "Service staff", "Kitchen"];
const USES: Record<string, string> = { Manager: "Phone app", Cashier: "Counter screen", Receptionist: "Counter screen", "Service staff": "Phone app", Kitchen: "Wall tablet" };

function usePeople(): [Person[], (p: Person[]) => void] {
  const all = settingsStore.use();
  const list = ((all.actions as Record<string, unknown> | undefined)?.staff as Person[] | undefined) ?? PEOPLE;
  return [list, (p) => settingsStore.set((cur) => ({ actions: { ...(cur.actions ?? {}), staff: p } }))];
}

type TeamPerson = { id: string; name: string; phone: string | null; email?: string | null; role: string; lastActive: number | null; you: boolean };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const shown = (t: TeamPerson): Person => ({
  id: t.id,
  name: t.you ? `${t.name} (you)` : t.name,
  contact: t.phone ? `+91 ${t.phone.slice(0, 5)} ${t.phone.slice(5)}` : (t.email ?? ""),
  role: t.role,
  uses: t.role === "Owner" ? "Phone app, console" : (USES[t.role] ?? "Phone app"),
  last: t.lastActive ? new Date(t.lastActive).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Invited, not joined yet"
});

/** Real data: the team from the server; changes are saved there (no undo). */
function useTeam() {
  const [people, setPeople] = useState<Person[] | null>(null);
  useEffect(() => {
    if (syncMode() !== "remote") return;
    api<{ people: TeamPerson[] }>("/api/v2/team")
      .then((data) => setPeople(data.people.map(shown)))
      .catch((error: Error) => toast(error.message, { tone: "bad" }));
  }, []);
  const call = async (path: string, method: "POST" | "PATCH" | "DELETE", payload?: unknown) => {
    const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined, credentials: "include" });
    const data = (await response.json().catch(() => ({}))) as { people?: TeamPerson[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "That didn't save. Try again.");
    if (data.people) setPeople(data.people.map(shown));
  };
  return { people, call };
}

/**
 * B46: the people table. Invite adds a row, by mobile number or, for someone with no number, by email;
 * Edit changes the role or removes someone, with Undo.
 */
export function StaffPeople() {
  const [localPeople, setPeople] = usePeople();
  const remote = syncMode() === "remote";
  const team = useTeam();
  const people = remote ? (team.people ?? []) : localPeople;
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  // A new invite starts with the mobile number; someone added by email is edited by email.
  const [mail, setMail] = useState(false);
  const [hi, setHi] = useState(-1);
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const { form, reset } = useLocalForm({ name: "", phone: "", email: "", role: "Cashier" });
  const open = (p: Person | "new") => {
    const byEmail = p !== "new" && p.contact.includes("@");
    reset(p === "new" ? { name: "", phone: "", email: "", role: "Cashier" } : { name: p.name, phone: p.contact.startsWith("+91") ? p.contact.slice(4) : "", email: byEmail ? p.contact : "", role: p.role });
    setMail(byEmail);
    setEditing(p);
  };
  useShortcuts({ i: () => open("new") });
  const save = () => {
    if (!form.validateAll()) return;
    const v = {
      name: String(form.values.get("name")).trim(),
      phone: mail ? "" : cleanMobile(String(form.values.get("phone") ?? "")),
      email: mail ? String(form.values.get("email") ?? "").trim().toLowerCase() : "",
      role: String(form.values.get("role"))
    };
    const before = people;
    const contact = v.email || (v.phone ? `+91 ${v.phone.slice(0, 5)} ${v.phone.slice(5)}` : "PIN on counter screen");
    if (remote) {
      const target = editing;
      const done =
        target === "new"
          ? v.email
            ? team.call("/api/v2/team", "POST", { name: v.name, email: v.email, job: v.role }).then(() => toast(`${v.name} added, a sign-in link is on its way to ${v.email}`, { tone: "ok" }))
            : team.call("/api/v2/team", "POST", { name: v.name, phone: v.phone, job: v.role }).then(() => toast(`${v.name} added, they sign in with this phone number`, { tone: "ok" }))
          : target && target.role !== "Owner"
            ? team.call(`/api/v2/team/${target.id}`, "PATCH", { name: v.name, job: v.role }).then(() => toast("Saved", { tone: "ok" }))
            : Promise.resolve(toast("The owner's details change in Shop profile.", { tone: "info" }));
      void done.then(() => setEditing(null)).catch((error: Error) => toast(error.message, { tone: "bad", ms: 5000 }));
      return;
    }
    if (editing === "new") {
      setPeople([...people, { id: `p${Date.now()}`, name: v.name, contact, role: v.role, uses: USES[v.role] ?? "Phone app", last: "Invited, not joined yet" }]);
      toast(`Invite sent to ${v.name} ${v.email ? "by email" : "on WhatsApp"} (demo)`, { tone: "ok", action: { label: "Undo", onClick: () => setPeople(before) } });
    } else if (editing) {
      setPeople(people.map((p) => (p.id === editing.id ? { ...p, name: v.name, role: editing.role === "Owner" ? "Owner" : v.role, uses: editing.role === "Owner" ? p.uses : USES[v.role] ?? p.uses, contact: v.phone || v.email ? contact : p.contact } : p)));
      toast("Saved", { tone: "ok", action: { label: "Undo", onClick: () => setPeople(before) } });
    }
    setEditing(null);
  };
  const remove = (p: Person) => {
    if (remote) {
      void team
        .call(`/api/v2/team/${p.id}`, "DELETE")
        .then(() => {
          setEditing(null);
          toast(`${p.name} removed. Their phone is signed out.`, { tone: "ok" });
        })
        .catch((error: Error) => toast(error.message, { tone: "bad" }));
      return;
    }
    const before = people;
    setPeople(people.filter((x) => x.id !== p.id));
    setEditing(null);
    toast(`${p.name} removed. Their phone is signed out.`, { tone: "ok", action: { label: "Undo", onClick: () => setPeople(before) } });
  };
  const onKey = (event: KeyboardEvent<HTMLTableSectionElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const next = Math.max(0, Math.min(people.length - 1, hi + (event.key === "ArrowDown" ? 1 : -1)));
    setHi(next);
    rows.current[next]?.focus();
  };
  const isPhoneRole = (role: string) => role === "Manager" || role === "Service staff" || role === "Owner";
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1 0 auto" }}>
          Staff and roles
        </h1>
        <button className="btn ink sm" type="button" onClick={() => open("new")} title="Invite (I)">
          <Icon name="plus" size={18} />
          Invite staff
        </button>
      </div>
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        Owners and managers use the phone app. Cashiers and receptionists use a shared counter screen with their own PIN.
      </p>
      <div style={{ overflowX: "auto", marginTop: "14px" }}>
        <table className="tbl" style={{ minWidth: "820px" }}>
          <thead>
            <tr>
              <th>Person</th>
              <th>Role</th>
              <th>Uses</th>
              <th>Last active</th>
              <th></th>
            </tr>
          </thead>
          <tbody onKeyDown={onKey}>
            {people.map((p, i) => (
              <tr
                key={p.id}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                tabIndex={i === Math.max(hi, 0) ? 0 : -1}
                className="arrive"
                style={{ background: i === hi ? "#f2f4f0" : undefined, outline: "none" }}
                onFocus={() => setHi(i)}
                onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open(p)}
              >
                <td>
                  <b>{p.name}</b>
                  <br />
                  <span className="muted" style={{ fontSize: "13px" }}>
                    {p.contact}
                  </span>
                </td>
                <td>
                  <span className="chip" style={{ background: roleTone(p.role).bg, color: roleTone(p.role).fg }}>
                    {p.role}
                  </span>
                </td>
                <td>{p.uses}</td>
                <td>{p.last}</td>
                <td>
                  <Act style={{ fontWeight: "600", color: roleTone(p.role).ink }} onClick={() => open(p)} aria-label={`Edit ${p.name}`}>
                    Edit
                  </Act>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sheet open={!!editing} onClose={() => setEditing(null)} label={editing === "new" ? "Invite staff" : "Edit staff"} dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px" }}>
              {editing === "new" ? (mail ? "Invite by email" : "Invite by phone number") : editing ? `Edit ${editing.name}` : ""}
            </p>
            <Field name="name" label="Name" check="name" autoComplete="off" />
            {editing !== "new" && editing?.role === "Owner" ? (
              <p className="muted" style={{ fontSize: "14px" }}>
                The owner&apos;s role and number change in Shop profile, with a code on the owner&apos;s phone.
              </p>
            ) : (
              <>
                <SelectField name="role" label="Role" defaultValue="Cashier" options={ROLES} hint="See what each role can do in the table below" />
                {mail ? (
                  <Field
                    name="email"
                    label="Email"
                    check={(v) => (emailPattern.test(v.trim()) ? null : "Enter an email address like name@gmail.com")}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    transform="lower"
                    placeholder="name@gmail.com"
                    readOnly={remote && editing !== "new"}
                    hint={remote && editing !== "new" ? "To change their email, remove them and invite the new one" : "They sign in with this email and a code, no password needed"}
                  />
                ) : (
                  <Field
                    name="phone"
                    label="Mobile number"
                    check={(v) => {
                      const role = String(form.values.get("role") ?? "Cashier");
                      if (!v.trim()) return remote && editing === "new" ? "Add their mobile number, or invite them by email" : isPhoneRole(role) ? "Managers and service staff sign in with a mobile number or email" : null;
                      const d = cleanMobile(v);
                      return d.length !== 10 || !/^[6-9]/.test(d) ? "Enter a 10-digit Indian mobile number." : null;
                    }}
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    transform="mobile"
                    placeholder="98765 43210"
                    readOnly={remote && editing !== "new"}
                    pre={<span className="muted" style={{ marginRight: "8px" }}>+91</span>}
                    hint={remote && editing !== "new" ? "To change their number, remove them and invite the new number" : remote ? "They sign in with this number and a code" : "Cashiers and receptionists can skip this: they get a PIN for the counter screen"}
                  />
                )}
                {editing === "new" && (
                  <Act style={{ fontWeight: 600, justifySelf: "start" }} onClick={() => setMail(!mail)}>
                    {mail ? "Invite by mobile number instead" : "No mobile number? Invite by email"}
                  </Act>
                )}
              </>
            )}
            <button type="button" className="btn signal lg" data-submit onClick={save}>
              {editing === "new" ? "Send invite" : "Save"}
            </button>
            {editing && editing !== "new" && editing.role !== "Owner" && (
              <button type="button" className="btn out" style={{ color: "#c21f1f", borderColor: "#c21f1f" }} onClick={() => remove(editing)}>
                Remove from shop
              </button>
            )}
          </div>
        </FormProvider>
      </Sheet>
    </>
  );
}

// ---------- B47 QR kit ----------

export interface ShareShop {
  name: string;
  local: string;
  slug: string;
  /** Today's specials for the status image. */
  specials: string[];
}

const noChanges = () => () => {};

function namedOrigin(fixed: string | undefined) {
  try {
    return fixed ? new URL(fixed).origin : "https://www.vyapaarmate.com";
  } catch {
    return "https://www.vyapaarmate.com";
  }
}

/** The shop's public link: the site's own address, or this browser's when none is set. */
export function useShopLink(slug: string) {
  const fixed = process.env.NEXT_PUBLIC_APP_URL;
  const named = namedOrigin(fixed);
  // With no address set, the live site links to where it is served from, known only in the browser.
  const origin = useSyncExternalStore(
    noChanges,
    () => (!fixed && syncMode() === "remote" ? window.location.origin : named),
    () => named
  );
  const href = `${origin}/b/${slug}`;
  return { href, text: href.replace(/^https?:\/\/(www\.)?/, "") };
}

/** Prints only the standee; the print window's "Save as PDF" makes the file. */
export function PrintStandee({ className, style, children, what }: { className?: string; style?: CSSProperties; children: ReactNode; what: string }) {
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => {
        toast(`${what}: choose "Save as PDF" in the print window to keep a file.`, { tone: "info", ms: 4500 });
        window.setTimeout(() => window.print(), 300);
      }}
    >
      {children}
    </button>
  );
}

function loadSvg(svg: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.includes("xmlns=") ? svg : svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
  });
}

/** Breaks a line of text into lines that fit `width` on the canvas. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A 1080 x 1920 status picture: the signboard, today's specials and the QR, as PNG. */
export function StatusImage({ shop, link, qr }: { shop: ShareShop; link: string; qr: string }) {
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1920;
      const g = c.getContext("2d");
      if (!g) throw new Error("no canvas");
      g.fillStyle = "#000";
      g.fillRect(0, 0, 1080, 1920);
      let y = 260;
      if (shop.local) {
        g.fillStyle = "#1ec926";
        g.font = "700 64px 'Anek Telugu', 'Anek Kannada', 'Anek Devanagari', sans-serif";
        g.fillText(shop.local, 90, y, 900);
        y += 140;
      }
      g.fillStyle = "#fff";
      g.font = "800 104px sans-serif";
      for (const line of wrap(g, shop.name, 900).slice(0, 2)) {
        g.fillText(line, 90, y, 900);
        y += 116;
      }
      if (shop.specials.length) {
        g.font = "600 52px sans-serif";
        y += 30;
        for (const line of wrap(g, `Today: ${shop.specials.join(", ")}`, 900).slice(0, 2)) {
          g.fillText(line, 90, y, 900);
          y += 70;
        }
      }
      g.fillStyle = "#fff";
      g.beginPath();
      g.roundRect(240, 760, 600, 600, 40);
      g.fill();
      const code = await loadSvg(qr);
      g.drawImage(code, 270, 790, 540, 540);
      g.fillStyle = "#a6ada3";
      g.font = "500 44px sans-serif";
      g.fillText("Scan or open", 90, 1520);
      g.fillStyle = "#fff";
      g.font = "700 48px sans-serif";
      g.fillText(link, 90, 1600, 900);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
      if (!blob) throw new Error("no image");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${shop.slug || "shop"}-status.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast("Status image saved. Post it from WhatsApp, Status.", { tone: "ok" });
    } catch {
      toast("Couldn't make the image in this browser. Try Chrome.", { tone: "bad" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <button className={`btn out sm${busy ? " busy" : ""}`} type="button" onClick={() => void make()}>
      Make image
    </button>
  );
}

export function CopyLink({ link, href }: { link: string; href: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      toast("Link copied", { tone: "ok" });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(`Copy this: ${link}`, { tone: "info" });
    }
  };
  return (
    <>
      <Inp value={link} readOnly type="text" style={{ flex: "1", minWidth: 0 }} aria-label="Your link" onFocus={(e) => e.currentTarget.select()} />
      <button className="btn signal sm" type="button" onClick={() => void copy()} aria-live="polite">
        {copied ? "Copied" : "Copy"}
      </button>
    </>
  );
}

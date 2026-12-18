"use client";

import "@/screens/join/parts/forms.css";
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { SyncProvider, useClient, useNow, useWorld } from "@/features/sync/react";
import { toSendByHand, whatsAppCounts } from "@/features/whatsapp";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { BUSINESS } from "@/features/sync/business";
import { Act, Icon, Sheet, toast } from "@/ui/vm";
import { demoStop, useRouter } from "@/ui/link";
import { SIGN_OUT_NOTE } from "@/features/sync/demo-scope";
import { Field, FieldError, FormProvider, SelectField, useLocalForm } from "@/screens/join/parts/form";
import { csv, download } from "@/screens/join/parts/pdf";
import { istDate, istTime } from "@/screens/join/parts/checks";
import { settingsStore, useBoard } from "./settings-form";
import { istDay, istStamp } from "@/features/sync/model";

const rowStyle: CSSProperties = { display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" };

/** A designed link or button whose action is a short confirmation (demo-only actions say so). */
export function ToastAct({ children, message, tone = "info", button, className, style }: { children: ReactNode; message: string; tone?: "ok" | "info"; button?: boolean; className?: string; style?: CSSProperties }) {
  const fire = () => toast(message, { tone, ms: 4200 });
  return button ? (
    <button type="button" className={className} style={style} onClick={fire}>
      {children}
    </button>
  ) : (
    <Act className={className} style={style} onClick={fire}>
      {children}
    </Act>
  );
}

/** Opens a sheet with designed content and an optional confirm button. */
export function SheetAct({
  children,
  title,
  body,
  confirm,
  done,
  danger,
  button,
  className,
  style
}: {
  children: ReactNode;
  title: string;
  body: ReactNode;
  confirm?: string;
  done?: string;
  danger?: boolean;
  button?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const Trigger = button ? "button" : Act;
  return (
    <>
      <Trigger type="button" className={className} style={style} onClick={() => setOpen(true)}>
        {children}
      </Trigger>
      <Sheet open={open} onClose={() => setOpen(false)} label={title} dialog>
        <p className="d" style={{ fontSize: "24px" }}>
          {title}
        </p>
        <div style={{ marginTop: "10px", fontSize: "15px", lineHeight: "1.5" }}>{body}</div>
        <div style={{ display: "grid", gap: "8px", marginTop: "18px" }}>
          {confirm && (
            <button
              type="button"
              className={`btn ${danger ? "danger" : "signal"} lg`}
              onClick={() => {
                setOpen(false);
                if (done) toast(done, { tone: "ok" });
              }}
            >
              {confirm}
            </button>
          )}
          <button type="button" className={confirm ? "btn ghost" : "btn out"} onClick={() => setOpen(false)} data-autofocus={!confirm || undefined}>
            {confirm ? "Cancel" : "Close"}
          </button>
        </div>
      </Sheet>
    </>
  );
}

/** B49: plays the chosen ring through the speaker (Web Audio; no file needed). */
export function PlayRing() {
  const board = useBoard();
  const play = () => {
    const kind = (board.get("ring") as string | undefined) ?? "bell";
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = kind === "bell" ? [880, 660, 880, 660] : [988, 1319];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === "bell" ? "triangle" : "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * (kind === "bell" ? 0.22 : 0.16);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === "bell" ? 0.5 : 0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
    window.setTimeout(() => void ctx.close(), 1600);
    toast(kind === "bell" ? "Counter bell, loud" : "Short chime", { tone: "info" });
  };
  return (
    <button className="btn out sm" style={{ marginTop: "10px" }} type="button" onClick={play}>
      <Icon name="speaker" size={18} />
      Play it
    </button>
  );
}

/** B49: the soundbox: language and a spoken test of "₹240 received". */
export function SoundboxAct() {
  const board = useBoard();
  const [open, setOpen] = useState(false);
  const lang = (board.get("soundLang") as string | undefined) ?? "Telugu";
  const test = () => {
    const text = lang === "Telugu" ? "రెండు వందల నలభై రూపాయలు అందాయి" : lang === "Hindi" ? "दो सौ चालीस रुपये मिले" : lang === "Kannada" ? "ಇನ್ನೂರ ನಲವತ್ತು ರೂಪಾಯಿ ಬಂದಿದೆ" : "Two hundred and forty rupees received";
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = { Telugu: "te-IN", Hindi: "hi-IN", Kannada: "kn-IN", English: "en-IN" }[lang] ?? "en-IN";
      window.speechSynthesis.speak(u);
    }
    toast(`"₹240 received", in ${lang}`, { tone: "info" });
  };
  return (
    <>
      <Act style={{ fontWeight: "600" }} onClick={() => setOpen(true)}>
        Open
      </Act>
      <Sheet open={open} onClose={() => setOpen(false)} label="Read payments aloud" dialog>
        <div data-form style={{ display: "grid", gap: "12px" }}>
          <p className="d" style={{ fontSize: "24px" }}>
            Read payments aloud
          </p>
          <SelectField name="soundLang" label="Language" defaultValue="Telugu" options={["Telugu", "Hindi", "Kannada", "English"]} hint="Only Cashfree-confirmed payments are read out" />
          <button type="button" className="btn out" onClick={test}>
            <Icon name="speaker" size={18} />
            Hear a test
          </button>
          <button type="button" className="btn signal lg" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      </Sheet>
    </>
  );
}

interface Device {
  id: string;
  title: string;
  sub: string;
  action: "Sign out" | "Unpair" | null;
  chip?: string;
}

const DEVICES: Device[] = [
  { id: "phone", title: "Venkata's phone", sub: "Owner, Vijayawada, now", action: null, chip: "This one" },
  { id: "counter", title: "Counter screen", sub: "Chrome on Windows, PIN lock", action: "Sign out" },
  { id: "kitchen", title: "Kitchen tablet", sub: "Paired 2 Nov", action: "Unpair" },
  { id: "srinivas", title: "Srinivas's phone", sub: "Manager, today 9:02 am", action: "Sign out" }
];

function useActions<T>(key: string, fallback: T): [T, (v: T) => void] {
  const all = settingsStore.use();
  const value = ((all.actions as Record<string, unknown> | undefined)?.[key] as T | undefined) ?? fallback;
  return [value, (v: T) => settingsStore.set((cur) => ({ actions: { ...(cur.actions ?? {}), [key]: v } }))];
}

type SignedIn = { id: string; kind: "web" | "app"; createdAt: number; lastSeen: number; current: boolean };

/** Shown only with the demo's sample data (the printer is simulated). */
export function DemoOnly({ children }: { children: ReactNode }) {
  return syncMode() === "remote" ? null : <>{children}</>;
}

/** The other side of DemoOnly: what a real shop sees in place of the demo's sample rows. */
export function LiveOnly({ children }: { children: ReactNode }) {
  return syncMode() === "remote" ? <>{children}</> : null;
}

/** B48 on real data: where this account is signed in, from the server; others can be signed out. */
function RealDeviceList() {
  const [list, setList] = useState<SignedIn[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<SignedIn | "others" | null>(null);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let live = true;
    fetch("/api/v2/auth/sessions", { credentials: "same-origin" })
      .then(async (res) => {
        const data = (await res.json()) as { sessions?: SignedIn[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Could not load your devices");
        if (live) {
          setList(data.sessions ?? []);
          setError(null);
        }
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load your devices"));
    return () => {
      live = false;
    };
  }, [version]);
  const signOut = async (id: string) => {
    setAsk(null);
    const res = await fetch(`/api/v2/auth/sessions?id=${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin" });
    const data = (await res.json().catch(() => ({}))) as { error?: string; signedOut?: number };
    if (!res.ok) toast(data.error ?? "Could not sign it out", { tone: "bad" });
    else toast(id === "others" ? `${data.signedOut ?? 0} other ${data.signedOut === 1 ? "device" : "devices"} signed out` : "Signed out", { tone: "ok" });
    load();
  };
  const nameOf = (d: SignedIn) => (d.current ? "This device" : d.kind === "app" ? "Phone app" : "Website");
  if (error) return <FieldError>{error}</FieldError>;
  if (!list) return <p className="muted" style={{ marginTop: "8px" }}>Loading</p>;
  const others = list.filter((d) => !d.current);
  return (
    <div style={{ marginTop: "4px" }}>
      {list.map((d, i) => (
        <div key={d.id} style={{ ...rowStyle, borderBottom: i < list.length - 1 ? rowStyle.borderBottom : undefined }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            {nameOf(d)}
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Signed in {istDate(d.createdAt)}, last used {istDate(d.lastSeen)} {istTime(d.lastSeen)}
            </span>
          </span>
          {d.current ? (
            <span className="chip ok">This one</span>
          ) : (
            <Act style={{ fontWeight: "600", color: "#c21f1f" }} onClick={() => setAsk(d)}>
              Sign out
            </Act>
          )}
        </div>
      ))}
      {others.length > 1 && (
        <button type="button" className="btn out sm" style={{ marginTop: "12px" }} onClick={() => setAsk("others")}>
          Sign out all other devices
        </button>
      )}
      <Sheet open={!!ask} onClose={() => setAsk(null)} label="Sign out" dialog>
        {ask && (
          <>
            <p className="d" style={{ fontSize: "24px" }}>
              {ask === "others" ? `Sign out ${others.length} other devices?` : `Sign out ${nameOf(ask).toLowerCase()}?`}
            </p>
            <p style={{ marginTop: "8px", fontSize: "15px" }}>It goes back to the sign-in screen. Orders are safe; they stay with the shop.</p>
            <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
              <button type="button" className="btn danger lg" onClick={() => void signOut(ask === "others" ? "others" : ask.id)}>
                Sign out
              </button>
              <button type="button" className="btn ghost" onClick={() => setAsk(null)}>
                Keep it
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

/** B48: signed-in devices; signing one out asks first and can be undone. */
export function DeviceList() {
  return syncMode() === "remote" ? <RealDeviceList /> : <DemoDeviceList />;
}

function DemoDeviceList() {
  const [gone, setGone] = useActions<string[]>("devicesGone", []);
  const [ask, setAsk] = useState<Device | null>(null);
  const list = DEVICES.filter((d) => !gone.includes(d.id));
  return (
    <div style={{ marginTop: "6px" }}>
      {list.map((d, i) => (
        <div key={d.id} style={{ ...rowStyle, borderBottom: i < list.length - 1 ? rowStyle.borderBottom : undefined }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            {d.title}
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              {d.sub}
            </span>
          </span>
          {d.chip ? (
            <span className="chip ok">{d.chip}</span>
          ) : (
            <Act
              style={{ fontWeight: "600", color: "#c21f1f" }}
              onClick={() => {
                if (d.action === "Sign out" && demoStop(SIGN_OUT_NOTE)) return;
                setAsk(d);
              }}
            >
              {d.action}
            </Act>
          )}
        </div>
      ))}
      <Sheet open={!!ask} onClose={() => setAsk(null)} label={ask ? `${ask.action} ${ask.title}` : "Sign out"} dialog>
        {ask && (
          <>
            <p className="d" style={{ fontSize: "24px" }}>
              {ask.action} {ask.title}?
            </p>
            <p style={{ marginTop: "8px", fontSize: "15px" }}>{ask.action === "Unpair" ? "The tablet stops showing kitchen tickets until you pair it again with a new code." : "It goes back to the sign-in screen. Orders on it are safe; they stay on the counter."}</p>
            <div style={{ display: "grid", gap: "8px", marginTop: "18px" }}>
              <button
                type="button"
                className="btn danger lg"
                onClick={() => {
                  const before = gone;
                  setGone([...gone, ask.id]);
                  setAsk(null);
                  toast(`${ask.title} ${ask.action === "Unpair" ? "unpaired" : "signed out"}`, { tone: "ok", action: { label: "Undo", onClick: () => setGone(before) } });
                }}
              >
                {ask.action}
              </button>
              <button type="button" className="btn ghost" onClick={() => setAsk(null)}>
                Keep it
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

/** B48: pairing a Bluetooth printer (simulated search). */
export function AddPrinter() {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<"search" | "found">("search");
  const start = () => {
    setStage("search");
    setOpen(true);
    window.setTimeout(() => setStage("found"), 1600);
  };
  return (
    <>
      <button className="btn out sm" type="button" onClick={start}>
        Add printer
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Add a printer" dialog>
        <p className="d" style={{ fontSize: "24px" }}>
          Add a printer
        </p>
        {stage === "search" ? (
          <p className="muted" style={{ marginTop: "12px", display: "flex", gap: "10px", alignItems: "center" }} aria-live="polite">
            <span className="live" /> Looking for Bluetooth printers nearby. Turn the printer on.
          </p>
        ) : (
          <button
            type="button"
            className="card row-btn arrive"
            style={{ marginTop: "12px", padding: "12px 14px", display: "flex", gap: "12px", alignItems: "center" }}
            onClick={() => {
              setOpen(false);
              toast("Printer paired. A test slip is printing (demo).", { tone: "ok" });
            }}
          >
            <Icon name="bluetooth" size={22} />
            <span style={{ flex: 1 }}>
              <b>RPP02N 58 mm</b>
              <br />
              <span className="muted" style={{ fontSize: "14px" }}>
                Demo printer, 2 m away
              </span>
            </span>
            <span className="chip">Pair</span>
          </button>
        )}
        <button type="button" className="btn ghost" style={{ width: "100%", marginTop: "12px" }} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </Sheet>
    </>
  );
}

function StoppedInner() {
  const world = useWorld();
  const people = Object.values(world.customers).filter((c) => c.shopId === BUSINESS && !c.offers);
  return people.length ? (
    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {people.map((c) => (
        <li key={c.id} style={{ ...rowStyle }}>
          <span style={{ flex: 1 }}>{c.name}</span>
          <span className="muted" style={{ fontSize: "14px" }}>
            {c.orders} orders
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">Loading the demo customers…</p>
  );
}

/** B45: the count and list of customers who said STOP to offers, from the demo data. */
export function StoppedOffers() {
  const [open, setOpen] = useState(false);
  return (
    <SyncProvider device={ownerKey()}>
      <StoppedCount onOpen={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} label="Stopped offers" dialog>
        <p className="d" style={{ fontSize: "24px" }}>
          Stopped offers
        </p>
        <p className="muted" style={{ fontSize: "14px", margin: "6px 0 8px" }}>
          They still get order updates. Offers and campaigns never include them.
        </p>
        <StoppedInner />
        <button type="button" className="btn out" style={{ width: "100%", marginTop: "14px" }} onClick={() => setOpen(false)}>
          Close
        </button>
      </Sheet>
    </SyncProvider>
  );
}

function StoppedCount({ onOpen }: { onOpen: () => void }) {
  const world = useWorld();
  const n = Object.values(world.customers).filter((c) => c.shopId === BUSINESS && !c.offers).length;
  // The demo's picture keeps a full list; a real shop shows its own count, none included.
  const shown = syncMode() === "remote" ? n : n || 9;
  return (
    <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        {shown} {shown === 1 ? "customer" : "customers"}
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          They never get offers again from this shop
        </span>
      </span>
      <Act style={{ fontWeight: "600" }} onClick={onOpen}>
        See list
      </Act>
    </div>
  );
}

/** B45 on real data: how the shop's WhatsApp updates went in the last 30 days, and the ones to send by hand. */
export function WhatsAppUpdates() {
  if (syncMode() !== "remote") return null;
  return (
    <SyncProvider device={ownerKey()}>
      <WhatsAppInner />
    </SyncProvider>
  );
}

function WhatsAppInner() {
  const world = useWorld();
  const client = useClient();
  const now = useNow(60_000);
  const shop = world.shops[BUSINESS];
  if (!shop || !now) return <p className="muted" style={{ padding: "12px 0" }}>Loading your updates…</p>;
  const agreed = Object.values(world.customers).filter((c) => c.shopId === shop.id && c.updates).length;
  const counts = whatsAppCounts(world, shop.id, now);
  const waiting = toSendByHand(world, shop.id, now);
  const send = (id: string) => {
    const r = client.mutate("message.sent", { messageId: id });
    if (!r.ok && r.error) toast(r.error, { tone: "bad" });
  };
  return (
    <>
      <div className="card" style={{ padding: "14px", marginTop: "8px" }} data-whatsapp-live>
        <p style={{ fontWeight: "600" }}>Order updates on WhatsApp</p>
        <p className="muted" style={{ fontSize: "14px" }}>
          {agreed ? `${agreed} ${agreed === 1 ? "customer has" : "customers have"} agreed to get them` : "Customers choose to get them when they order"}
        </p>
        <p className="muted" style={{ fontSize: "14px" }}>
          They go from VyapaarMate&apos;s WhatsApp number in your shop&apos;s name, and replies show on Campaigns
        </p>
      </div>
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Last 30 days</p>
      <div style={{ marginTop: "6px" }}>
        <div style={rowStyle}>
          <span style={{ flex: "1", fontSize: "16px" }}>Sent</span>
          <b className="num">{counts.sent}</b>
        </div>
        <div style={{ ...rowStyle, borderBottom: counts.sending ? rowStyle.borderBottom : "none" }}>
          <span style={{ flex: "1", fontSize: "16px" }}>Not sent</span>
          <b className="num" style={counts.notSent ? { color: "#c21f1f" } : undefined}>
            {counts.notSent}
          </b>
        </div>
        {counts.sending > 0 && (
          <div style={{ ...rowStyle, borderBottom: "none" }}>
            <span style={{ flex: "1", fontSize: "16px" }}>Sending now</span>
            <b className="num">{counts.sending}</b>
          </div>
        )}
      </div>
      {waiting.length > 0 && (
        <>
          <p style={{ fontWeight: "600", marginTop: "14px" }}>Send from your phone</p>
          <div style={{ marginTop: "6px" }}>
            {waiting.map((w, i) => (
              <div key={w.message.id} style={{ ...rowStyle, borderBottom: i < waiting.length - 1 ? rowStyle.borderBottom : "none" }}>
                <span style={{ flex: "1", minWidth: 0, fontSize: "16px", lineHeight: "1.35" }}>
                  {w.name}
                  <br />
                  <span className="muted" style={{ fontSize: "14px" }}>
                    {w.message.text.replace(`${shop.name}: `, "")}
                  </span>
                </span>
                <a className="btn out sm" href={w.link} target="_blank" rel="noopener noreferrer" data-send-by-hand onClick={() => send(w.message.id)}>
                  Send
                </a>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="panel" style={{ padding: "14px 16px", marginTop: "10px", fontSize: "14px", lineHeight: "1.5" }}>
        When an update can&apos;t go by itself, it shows here and on the order, with a button that opens WhatsApp on your phone with the message written
      </div>
    </>
  );
}

function ExportInner({ kind, label }: { kind: "all" | "accountant"; label: string }) {
  const world = useWorld();
  const run = () => {
    const orders = Object.values(world.orders).filter((o) => o.shopId === BUSINESS);
    const rows: (string | number)[][] =
      kind === "all"
        ? [["Order", "Customer", "Phone", "Status", "Paid", "Method", "Total (₹)", "Placed"], ...orders.map((o) => [o.token, o.customer, o.phone, o.status, o.pay, o.method, o.total / 100, istStamp(o.createdAt)])]
        : [["Bill", "Date", "Taxable (₹)", "CGST (₹)", "SGST (₹)", "Total (₹)"], ...orders.filter((o) => o.status !== "CANCELLED").map((o) => [o.token, istDay(o.createdAt), (o.subtotal - o.discount) / 100, o.gst / 200, o.gst / 200, o.total / 100])];
    const name = world.shops[BUSINESS]?.slug || "shop";
    download(csv(rows), kind === "all" ? `${name}-orders.csv` : `${name}-gst-summary.csv`);
    toast(`${label}: ${orders.length} orders exported`, { tone: "ok" });
  };
  return (
    <Act style={{ fontWeight: "600" }} onClick={run}>
      Export
    </Act>
  );
}

/** B51: exports built from the demo orders. */
export function ExportAct({ kind, label }: { kind: "all" | "accountant"; label: string }) {
  return (
    <SyncProvider device={ownerKey()}>
      <ExportInner kind={kind} label={label} />
    </SyncProvider>
  );
}

/** B51: deleting the shop asks for its name first. Demo: nothing is deleted. */
/**
 * Delete this shop. Closing has no server step yet: the demo says nothing was deleted; a real shop
 * asks us in Help, as on the phone. The name to type is the shop's own.
 */
export function DeleteShop({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <SyncProvider device={ownerKey()}>
      <DeleteShopSheet style={style}>{children}</DeleteShopSheet>
    </SyncProvider>
  );
}

function DeleteShopSheet({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const name = useWorld().shops[BUSINESS]?.name ?? "this shop";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { form, reset } = useLocalForm({ name: "" });
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="row-btn"
        style={style}
        onClick={() => {
          reset({ name: "" });
          setErr(null);
          setOpen(true);
        }}
      >
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Delete this shop" dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px", color: "#c21f1f" }}>
              Delete {name}?
            </p>
            <p style={{ fontSize: "15px" }}>Your link and QR stop working at once. Bills stay as long as tax law requires; everything else is deleted after 30 days.</p>
            <Field name="name" label="Type the shop name to confirm" placeholder={name} check={(v) => (v.trim().toLowerCase() !== name.toLowerCase() ? `Type ${name} exactly.` : null)} />
            {err && <FieldError>{err}</FieldError>}
            <button
              type="button"
              className="btn danger lg"
              data-submit
              onClick={() => {
                if (!form.validateAll()) return;
                setOpen(false);
                if (syncMode() !== "remote") {
                  toast("Demo: nothing was deleted. In the real app this starts the 30-day countdown.", { tone: "info", ms: 5000 });
                  return;
                }
                toast("Tell us in the chat and we close the shop and start the 30-day countdown", { tone: "info", ms: 5000 });
                router.push("/console/help", { transitionTypes: ["nav-forward"] });
              }}
            >
              Delete this shop
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Keep my shop
            </button>
          </div>
        </FormProvider>
      </Sheet>
    </>
  );
}

/** AI7: "Change" for the morning-plan time and the language and voice; saved with the page. */
export function MitraPick({ name, label, options, defaultValue, title }: { name: string; label: string; options: string[]; defaultValue: string; title: string }) {
  const board = useBoard();
  const [open, setOpen] = useState(false);
  const value = (board.get(name) as string | undefined) ?? defaultValue;
  return (
    <>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        <b style={{ fontWeight: "600" }}>{label}</b>
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {value}
        </span>
      </span>
      <Act style={{ fontWeight: "600" }} onClick={() => setOpen(true)}>
        Change
      </Act>
      <Sheet open={open} onClose={() => setOpen(false)} label={title} dialog>
        <div data-form style={{ display: "grid", gap: "12px" }}>
          <p className="d" style={{ fontSize: "24px" }}>
            {title}
          </p>
          <SelectField name={name} label={label} defaultValue={defaultValue} options={options} />
          <button type="button" className="btn signal lg" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      </Sheet>
    </>
  );
}

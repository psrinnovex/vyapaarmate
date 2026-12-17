"use client";

import Link from "@/ui/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Act, Icon, Inp, Sheet, toast } from "@/ui/vm";
import { useClient, useSnapshot } from "@/features/sync/react";
import { inr, time } from "@/features/sync/format";
import { cleanPhone, phonePattern, type Order } from "@/features/sync/model";
import { chime, CLINIC_SHOP, Connecting, FlashOnChange, Money, isToday, mins, moneyToday, stepAt, useClock, useKeys, useListKeys, useScrollHighlight, useUnlockSound } from "./live";
import { useLocal } from "./local-store";
import { typedMobile } from "@/screens/join/parts/checks";
import { clinicStore, clinicToken, doctorOnDuty, queueOf, type Doctor } from "./clinic";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 39 };
const service = (o: Order) => o.lines.map((l) => l.name).join(", ");

function useCallNext() {
  const client = useClient();
  return (seeing: Order | null, next: Order | undefined) => {
    if (seeing && !client.mutate("order.status", { orderId: seeing.id, status: "DELIVERED" }).ok) return;
    if (!next) {
      if (seeing) toast(`Token ${clinicToken(seeing)} done. Nobody is waiting.`, { tone: "ok" });
      return;
    }
    if (next.status === "NEW" && !client.mutate("order.status", { orderId: next.id, status: "ACCEPTED" }).ok) return;
    if (!client.mutate("order.status", { orderId: next.id, status: "PREPARING" }).ok) return;
    clinicStore.set((c) => ({ ...c, skipped: c.skipped.filter((id) => id !== next.id) }));
    toast(`Token ${clinicToken(next)} called. The waiting-room screen shows it now.`, { tone: "ok" });
  };
}

function ClinicWalkIn({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { world } = useSnapshot();
  const client = useClient();
  const services = Object.values(world.items).filter((i) => i.shopId === CLINIC_SHOP && i.available);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [item, setItem] = useState("");
  const [err, setErr] = useState<{ name?: string; phone?: string }>({});
  const nameRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const phoneRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const nameErr = () => (name.trim().length < 2 ? "Add the patient's name." : undefined);
  const phoneErr = () => (phonePattern.test(cleanPhone(phone)) ? undefined : "Enter a 10-digit mobile number so we can tell them when it's their turn.");
  const submit = () => {
    const e = { name: nameErr(), phone: phoneErr() };
    setErr(e);
    if (e.name) return nameRef.current?.focus();
    if (e.phone) return phoneRef.current?.focus();
    const placed = client.mutate("order.place", {
      shopId: CLINIC_SHOP,
      customer: { name: name.trim(), phone, updates: true, offers: false },
      type: "SERVICE_AT_LOCATION",
      lines: [{ itemId: item || services[0]?.id, qty: 1 }],
      method: "CASH"
    });
    if (!placed.ok) return;
    client.mutate("order.status", { orderId: `o_${placed.id}`, status: "ACCEPTED" });
    const token = Object.values(world.orders).filter((o) => o.shopId === CLINIC_SHOP).reduce((m, o) => Math.max(m, o.token), 100) + 1;
    toast(`${name.trim()} has token ${token - 100}`, { tone: "ok" });
    setName("");
    setPhone("");
    setErr({});
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} label="Add walk-in patient" dialog>
      <p className="d" style={{ fontSize: 26 }}>
        Add walk-in
      </p>
      <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
        They get the next token and are marked as here.
      </p>
      <div data-form style={{ display: "grid", gap: 12, marginTop: 12 }}>
        <label className="lbl">
          Patient&apos;s name
          <Inp ref={nameRef} data-autofocus value={name} invalid={!!err.name} autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={() => name && setErr({ ...err, name: nameErr() })} />
          {err.name && (
            <span className="field-error" role="alert">
              {err.name}
            </span>
          )}
        </label>
        <label className="lbl">
          Mobile number
          <Inp ref={phoneRef} type="tel" inputMode="tel" autoComplete="off" placeholder="98765 43210" pre={<span className="muted">+91</span>} value={phone} invalid={!!err.phone} onChange={(e) => setPhone(typedMobile(e.target.value))} onBlur={() => phone && setErr({ ...err, phone: phoneErr() })} />
          {err.phone && (
            <span className="field-error" role="alert">
              {err.phone}
            </span>
          )}
        </label>
        <label className="lbl">
          Consultation
          <span className="inp">
            <select value={item} onChange={(e) => setItem(e.target.value)} style={{ flex: 1, border: 0, background: "transparent", font: "inherit", height: "100%" }}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}, {inr(s.price)}
                </option>
              ))}
            </select>
          </span>
        </label>
        <button type="button" className="btn signal lg" data-submit onClick={submit}>
          Give a token
        </button>
      </div>
    </Sheet>
  );
}

// ---------- B56 reception ----------

export function Reception() {
  const { world, ready } = useSnapshot();
  const client = useClient();
  const clinic = useLocal(clinicStore);
  const now = useClock(15_000);
  const reduce = useReducedMotion();
  const call = useCallNext();
  const doctor = doctorOnDuty(clinic);
  const { seeing, waiting, gone } = queueOf(world, clinic, now);
  const next = waiting.find((o) => o.status === "ACCEPTED" && !clinic.skipped.includes(o.id)) ?? waiting.find((o) => o.status === "ACCEPTED") ?? waiting[0];
  const fees = moneyToday(world, CLINIC_SHOP, now);
  const [walkIn, setWalkIn] = useState(false);
  const [hlId, setHlId] = useState<string | null>(null);
  const hl = waiting.find((o) => o.id === hlId) ?? null;
  useScrollHighlight(hl?.id ?? null);
  const lastMessage = Object.values(world.messages)
    .filter((m) => m.shopId === CLINIC_SHOP && isToday(m.at, now))
    .sort((a, b) => b.at - a.at)[0];
  const msgOrder = lastMessage?.orderId ? world.orders[lastMessage.orderId] : null;

  const checkIn = (o: Order) => client.mutate("order.status", { orderId: o.id, status: "ACCEPTED" }).ok && toast(`Token ${clinicToken(o)} is here`, { tone: "ok" });
  const skip = (o: Order) => {
    clinicStore.set((c) => ({ ...c, skipped: [...c.skipped.filter((id) => id !== o.id), o.id] }));
    toast(`Token ${clinicToken(o)} moved to the end of the queue`, { tone: "ok", action: { label: "Undo", onClick: () => clinicStore.set((c) => ({ ...c, skipped: c.skipped.filter((id) => id !== o.id) })) } });
  };
  useListKeys({
    count: waiting.length,
    enabled: !walkIn,
    onMove: (d) => {
      const i = hl ? waiting.indexOf(hl) : -1;
      const n = waiting[Math.max(0, Math.min(waiting.length - 1, i < 0 ? 0 : i + d))];
      if (n) setHlId(n.id);
    },
    onOpen: () => hl && (hl.status === "NEW" ? checkIn(hl) : skip(hl))
  });
  useKeys(
    {
      n: () => (next || seeing ? call(seeing, next) : toast("Nobody is waiting", { tone: "info" })),
      c: () => hl?.status === "NEW" && checkIn(hl),
      s: () => hl?.status === "ACCEPTED" && skip(hl),
      w: () => setWalkIn(true)
    },
    !walkIn
  );

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
          Today&apos;s queue
        </h1>
        <Link className="chip" href="/console/doctors" style={{ textDecoration: "none", color: "inherit" }} title={doctor ? "Change who is on today's queue" : "Add the clinic's doctors"}>
          {doctor ? `${doctor.name}, ${doctor.hours}` : "Add a doctor"}
        </Link>
        <button type="button" className="btn out sm" onClick={() => setWalkIn(true)} title="Add walk-in (W)">
          <Icon name="plus" size={16} />
          Add walk-in
        </button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "18px" }}>
        <div style={{ flex: "999 1 520px", minWidth: "0" }}>
          <div className="night" style={{ borderRadius: "16px", padding: "18px 20px", display: "flex", gap: "20px", alignItems: "center", flexWrap: "wrap" }}>
            <div>
              <p style={{ fontSize: "14px", color: "#a6ada3" }}>Now seeing</p>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p key={seeing?.id ?? "none"} className="num" initial={reduce ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }} transition={SPRING} style={{ fontSize: "72px", lineHeight: "0.95", color: "#1ec926", minWidth: 70 }}>
                  {seeing ? clinicToken(seeing) : "–"}
                </motion.p>
              </AnimatePresence>
            </div>
            <div style={{ flex: "1", minWidth: "200px" }}>
              {seeing ? (
                <>
                  <p style={{ fontSize: "17px", fontWeight: "600" }}>
                    {seeing.customer}, {service(seeing).toLowerCase()}
                  </p>
                  <p style={{ fontSize: "14px", color: "#a6ada3" }}>With the doctor for {mins(stepAt(seeing, "PREPARING") ?? seeing.updatedAt, now).replace("just now", "under a minute")}</p>
                </>
              ) : (
                <p style={{ fontSize: "17px", fontWeight: "600" }}>{ready ? "The doctor is free." : "Connecting"}</p>
              )}
            </div>
            <button type="button" className="btn signal lg" aria-disabled={!next && !seeing} onClick={() => call(seeing, next)} title="Call the next token (N)">
              {next ? `Call token ${clinicToken(next)}` : seeing ? `Token ${clinicToken(seeing)} done` : "Nobody waiting"}
            </button>
          </div>
          {!ready ? (
            <Connecting />
          ) : (
            <div className="live-scroll">
              <table className="tbl" style={{ marginTop: "14px", minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Patient</th>
                    <th>Came by</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {waiting.map((o) => {
                      const skipped = clinic.skipped.includes(o.id);
                      const here = o.status === "ACCEPTED";
                      return (
                        <motion.tr key={o.id} layout={reduce ? false : "position"} initial={reduce ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING} data-hl-id={o.id} className={hlId === o.id ? "live-hl" : undefined}>
                          <td className="num" style={{ fontSize: "20px" }}>
                            {clinicToken(o)}
                          </td>
                          <td>
                            <b>{o.customer}</b>
                            <br />
                            <span className="muted" style={{ fontSize: "13px" }}>
                              {service(o)}
                              {skipped ? ", skipped once" : ""}
                            </span>
                          </td>
                          <td>{o.customer === "Walk-in" || o.method === "CASH" ? "Reception" : `Booked ${time(o.createdAt)}`}</td>
                          <td>
                            <FlashOnChange value={o.status} className={here ? "chip ok" : "chip"}>
                              {here ? "Here" : "Not yet"}
                            </FlashOnChange>
                          </td>
                          <td>
                            {here ? (
                              <button type="button" className="btn out sm" onClick={() => skip(o)} title="Skip: move to the end (S)">
                                Skip
                              </button>
                            ) : (
                              <button type="button" className="btn signal sm" onClick={() => checkIn(o)} title="Check in (C)">
                                Check in
                              </button>
                            )}
                          </td>
                        </motion.tr>
                      );
                    })}
                    {gone.slice(0, 3).map((o) => (
                      <motion.tr key={o.id} layout={reduce ? false : "position"} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <td className="num" style={{ fontSize: "20px", color: "#5b6259" }}>
                          {clinicToken(o)}
                        </td>
                        <td style={{ color: "#5b6259" }}>
                          <b>{o.customer}</b>
                        </td>
                        <td style={{ color: "#5b6259" }}>{o.customer === "Walk-in" || o.method === "CASH" ? "Reception" : `Booked ${time(o.createdAt)}`}</td>
                        <td>{o.status === "CANCELLED" ? <span className="chip bad">{o.cancelReason === "No-show" ? "No-show" : "Cancelled"}</span> : <span className="chip">Seen</span>}</td>
                        <td />
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
              {!waiting.length && (
                <p className="muted" style={{ padding: "12px" }}>
                  Nobody is waiting. Patients who book or join online appear here at once.
                </p>
              )}
            </div>
          )}
        </div>
        <aside style={{ flex: "1 1 260px", display: "grid", gap: "12px", alignContent: "start" }}>
          <div className="panel" style={{ padding: "14px" }}>
            <p className="muted" style={{ fontSize: "13px" }}>
              Fees today
            </p>
            <Money paise={fees.total} className="num" style={{ fontSize: "30px", display: "block" }} />
            <p style={{ fontSize: "13px" }} className="muted">
              UPI {inr(fees.upi)}, cash {inr(fees.cash)}. No GST on consultations.
            </p>
          </div>
          <div className="card" style={{ padding: "14px" }}>
            <p style={{ fontWeight: "600" }}>Waiting-room screen</p>
            <p className="muted" style={{ fontSize: "14px" }}>
              Showing on the TV: token numbers only, never names.
            </p>
            <Link className="btn out sm" style={{ marginTop: "8px" }} href="/console/waiting-room" target="_blank">
              Open screen
            </Link>
          </div>
          <div className="card" style={{ padding: "14px" }}>
            <p style={{ fontWeight: "600" }}>Messages</p>
            <p className="muted" style={{ fontSize: "14px" }}>
              {lastMessage ? (
                <FlashOnChange value={lastMessage.id + lastMessage.status}>
                  {msgOrder ? `Token ${clinicToken(msgOrder)}` : "A patient"} {lastMessage.status === "FAILED" ? "was not sent" : "was told"} &ldquo;{lastMessage.text.replace(/^[^:]+: /, "")}&rdquo; on WhatsApp at {time(lastMessage.at)}.
                </FlashOnChange>
              ) : (
                "WhatsApp updates to patients show here."
              )}
            </p>
          </div>
        </aside>
      </div>
      <ClinicWalkIn open={walkIn} onClose={() => setWalkIn(false)} />
    </>
  );
}

// ---------- B57 waiting-room TV ----------

export function WaitingRoom() {
  const { world, ready } = useSnapshot();
  const clinic = useLocal(clinicStore);
  const now = useClock(10_000);
  const reduce = useReducedMotion();
  const shop = world.shops[CLINIC_SHOP];
  const doctor = doctorOnDuty(clinic);
  const { seeing, waiting } = queueOf(world, clinic, now);
  const nextUp = [...waiting.filter((o) => o.status === "ACCEPTED" && !clinic.skipped.includes(o.id)), ...waiting.filter((o) => o.status !== "ACCEPTED" || clinic.skipped.includes(o.id))].slice(0, 3);
  const seen = useRef<string | null | undefined>(undefined);
  useUnlockSound();
  useEffect(() => {
    if (!ready) return;
    const id = seeing?.id ?? null;
    if (seen.current !== undefined && id && id !== seen.current) chime("call");
    seen.current = id;
  }, [ready, seeing?.id]);

  return (
    <>
      <div className="tv-head" style={{ display: "flex", alignItems: "center", gap: "20px" }}>
        <div className="board tv-board" style={{ background: "#111611" }}>
          <span className="loc" style={{ fontSize: "26px" }}>
            {shop?.local ?? "కేర్ క్లినిక్"}
          </span>
          <span className="en" style={{ fontSize: "26px" }}>
            {shop?.name ?? "Care Clinic"}
          </span>
        </div>
        <p style={{ flex: "1", fontSize: "24px", color: "#a6ada3" }}>{doctor?.name ?? ""}</p>
        <p className="num" style={{ fontSize: "40px" }}>
          {now ? time(now) : ""}
        </p>
      </div>
      <div className="tv-stage" style={{ display: "flex", gap: "40px", marginTop: "40px", flex: "1" }}>
        <div style={{ flex: "1.3", background: "#111611", borderRadius: "28px", padding: "32px 40px", display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }} aria-live="assertive">
          <p style={{ fontSize: "34px", color: "#a6ada3" }}>{seeing ? "Now seeing token" : "The doctor will call you soon"}</p>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={seeing?.id ?? "none"} className="num tv-now" initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ y: -60, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 33 }} style={{ lineHeight: "0.85", color: "#1ec926", transformOrigin: "left center" }}>
              {seeing ? clinicToken(seeing) : "–"}
            </motion.p>
          </AnimatePresence>
        </div>
        <div style={{ flex: "1", display: "grid", gap: "16px", alignContent: "center" }}>
          <p style={{ fontSize: "30px", color: "#a6ada3" }}>Next</p>
          <AnimatePresence initial={false}>
            {nextUp.map((o, i) => (
              <motion.p key={o.id} layout={!reduce} initial={reduce ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={SPRING} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: i < nextUp.length - 1 ? "2px solid #262d25" : undefined, paddingBottom: "12px", gap: 12 }}>
                <span className={`num${i ? "" : " tv-next"}`} style={{ fontSize: i ? "80px" : "96px", lineHeight: "1", color: i ? "#a6ada3" : undefined }}>
                  {clinicToken(o)}
                </span>
                {i === 0 && <span style={{ fontSize: "26px" }}>Please be ready</span>}
              </motion.p>
            ))}
          </AnimatePresence>
          {ready && !nextUp.length && <p style={{ fontSize: "26px", color: "#a6ada3" }}>Nobody else is waiting</p>}
        </div>
      </div>
      <p style={{ fontSize: "22px", color: "#a6ada3", marginTop: "24px" }}>Join the queue from your phone: scan the QR at the reception desk. Token numbers only; no names are shown.</p>
    </>
  );
}

// ---------- B58 doctors ----------

function Field({ label, value, onSave, money, error }: { label: string; value: string; onSave: (v: string) => string | null; money?: boolean; error?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [err, setErr] = useState("");
  return (
    <label className="lbl" style={{ marginTop: "4px", minWidth: 0 }}>
      {label}
      <Inp
        value={draft ?? value}
        pre={money ? <span>₹</span> : undefined}
        inputMode={money ? "numeric" : undefined}
        invalid={!!(err || error)}
        style={{ height: "48px", gap: "8px", minWidth: 0 }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft === null || draft === value) return setDraft(null);
          const problem = onSave(draft);
          setErr(problem ?? "");
          if (!problem) setDraft(null);
        }}
      />
      {(err || error) && (
        <span className="field-error" role="alert">
          {err || error}
        </span>
      )}
    </label>
  );
}

export function Doctors() {
  const clinic = useLocal(clinicStore);
  const [selId, setSelId] = useState<string | null>(null);
  const [editing, setEditing] = useState<"" | "week" | "queue" | "leave">("");
  const sel = clinic.doctors.find((d) => d.id === selId) ?? clinic.doctors[0];
  const update = (patch: Partial<Doctor>, word = "Saved") => {
    clinicStore.set((c) => ({ ...c, doctors: c.doctors.map((d) => (d.id === sel.id ? { ...d, ...patch } : d)) }));
    toast(word, { tone: "ok" });
  };
  const add = () => {
    const id = `d${Date.now().toString(36)}`;
    clinicStore.set((c) => ({ ...c, doctors: [...c.doctors, { id, name: "New doctor", registered: "", qualifications: "MBBS", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Sat", hours: "10 am to 1 pm", perPatient: 15, queue: "Opens 9:30 am, closes when 30 tokens are given", leaveUntil: "" }] }));
    setSelId(id);
    toast("Doctor added. Fill in their details on the right.", { tone: "ok" });
  };
  useListKeys({
    count: clinic.doctors.length,
    onMove: (d) => {
      const i = clinic.doctors.indexOf(sel);
      setSelId(clinic.doctors[Math.max(0, Math.min(clinic.doctors.length - 1, i + d))].id);
    },
    onOpen: () => document.querySelector<HTMLInputElement>("#doctor-editor input")?.focus()
  });
  const rupees = (v: string) => {
    const n = Number(v.replace(/[^\d]/g, ""));
    return v.trim() && Number.isFinite(n) && n >= 0 && n <= 10_000 ? n * 100 : null;
  };
  const head = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
      <h1 className="d" style={{ fontSize: "32px", flex: "1" }}>
        Doctors
      </h1>
      <button type="button" className="btn ink sm" onClick={add}>
        <Icon name="plus" size={18} />
        Add doctor
      </button>
    </div>
  );
  if (!sel) {
    return (
      <>
        {head}
        <p className="muted" style={{ marginTop: "16px", maxWidth: 520 }}>
          No doctors yet, add each doctor with their council registration so patients know who treats them
        </p>
      </>
    );
  }
  return (
    <>
      {head}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px" }}>
        <section style={{ flex: "1 1 380px", minWidth: "0" }} aria-label="Doctors at the clinic">
          {clinic.doctors.map((d) => {
            const on = d.id === sel.id;
            return (
              <button key={d.id} type="button" aria-pressed={on} onClick={() => setSelId(d.id)} className={on ? "slip" : "card"} style={{ padding: on ? "14px" : "15px", marginTop: "10px", display: "block", width: "100%", textAlign: "left", font: "inherit", color: "inherit" }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <b>{d.name}</b>
                  {d.leaveUntil ? <span className="chip wait">On leave till {d.leaveUntil}</span> : <span className="chip ok">{clinic.onDuty === d.id ? "On today's queue" : "Seeing patients"}</span>}
                </span>
                <span className="muted" style={{ fontSize: "14px", display: "block" }}>
                  {d.qualifications}
                </span>
                <span style={{ fontSize: "14px", marginTop: "4px", display: "block" }}>
                  APMC {d.reg || "[reg. no.]"}, fee {inr(d.fee)}, {d.days}, {d.hours}
                </span>
              </button>
            );
          })}
        </section>
        <section id="doctor-editor" key={sel.id} style={{ flex: "1 1 380px", minWidth: "0" }} aria-label={`${sel.name}'s details`}>
          <p className="d" style={{ fontSize: "22px" }}>
            <FlashOnChange value={sel.name}>{sel.name}</FlashOnChange>
          </p>
          <div data-form style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))", gap: "12px", marginTop: 6 }}>
            <Field
              label="Name as registered"
              value={sel.registered}
              onSave={(v) => {
                if (v.trim().length < 4) return "Write the name as it appears on the council register.";
                const short = v.trim().replace(/^Dr\.?\s*/i, "");
                update({ registered: v.trim(), name: `Dr. ${short}` });
                return null;
              }}
            />
            <Field label="Qualifications" value={sel.qualifications} onSave={(v) => (v.trim().length < 3 ? "Add at least one recognised qualification, like MBBS." : (update({ qualifications: v.trim() }), null))} />
            <Field label="Medical council" value={sel.council} onSave={(v) => (v.trim().length < 3 ? "Name the council that registered the doctor." : (update({ council: v.trim() }), null))} />
            <Field label="Registration number" value={sel.reg} onSave={(v) => (v.trim() && !/^[A-Za-z0-9/-]{3,20}$/.test(v.trim()) ? "Use the number on the registration certificate (letters, digits, / or -)." : (update({ reg: v.trim() }), null))} />
            <Field label="Consultation fee" money value={String(sel.fee / 100)} onSave={(v) => (rupees(v) === null ? "Enter a fee in rupees, up to ₹10,000." : (update({ fee: rupees(v) as number }), null))} />
            <Field label="Follow-up within 7 days" money value={String(sel.followUp / 100)} onSave={(v) => (rupees(v) === null ? "Enter a fee in rupees, up to ₹10,000." : (update({ followUp: rupees(v) as number }), null))} />
          </div>
          <p style={{ fontWeight: "600", marginTop: "14px" }}>Weekly hours</p>
          <div style={{ marginTop: "6px" }}>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
              {editing === "week" ? (
                <form
                  style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(120px, 100%), 1fr))", gap: 8, alignItems: "end" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const per = Number(f.get("per"));
                    if (!String(f.get("days")).trim() || !String(f.get("hours")).trim() || !(per >= 5 && per <= 60)) return toast("Fill in the days, the hours and 5 to 60 minutes a patient", { tone: "bad" });
                    update({ days: String(f.get("days")).trim(), hours: String(f.get("hours")).trim(), perPatient: per }, "Weekly hours saved");
                    setEditing("");
                  }}
                >
                  <label className="lbl" style={{ fontSize: 13 }}>
                    Days
                    <Inp name="days" defaultValue={sel.days} data-autofocus style={{ height: 44 }} />
                  </label>
                  <label className="lbl" style={{ fontSize: 13 }}>
                    Hours
                    <Inp name="hours" defaultValue={sel.hours} style={{ height: 44 }} />
                  </label>
                  <label className="lbl" style={{ fontSize: 13 }}>
                    Min each
                    <Inp name="per" type="number" min={5} max={60} defaultValue={sel.perPatient} style={{ height: 44 }} />
                  </label>
                  <button className="btn ink sm" type="submit">
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    {sel.days}
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {sel.hours}, about {sel.perPatient} min a patient
                    </span>
                  </span>
                  <Act onClick={() => setEditing("week")} style={{ fontWeight: "600" }} aria-label="Change weekly hours">
                    Change
                  </Act>
                </>
              )}
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: "1px solid #dfe3dc" }}>
              {editing === "queue" ? (
                <form
                  style={{ flex: 1, display: "flex", gap: 8, alignItems: "end" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = String(new FormData(e.currentTarget).get("queue")).trim();
                    if (v.length < 5) return toast("Say when the queue opens and when it closes", { tone: "bad" });
                    update({ queue: v }, "Queue times saved");
                    setEditing("");
                  }}
                >
                  <label className="lbl" style={{ fontSize: 13, flex: 1 }}>
                    Today&apos;s queue
                    <Inp name="queue" defaultValue={sel.queue} style={{ height: 44 }} />
                  </label>
                  <button className="btn ink sm" type="submit">
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    Today&apos;s queue{clinic.onDuty === sel.id ? "" : " (another doctor)"}
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {sel.queue}
                    </span>
                  </span>
                  {clinic.onDuty !== sel.id && !sel.leaveUntil && (
                    <Act onClick={() => (clinicStore.set((c) => ({ ...c, onDuty: sel.id })), toast(`${sel.name} is on today's queue. The waiting-room screen shows the name.`, { tone: "ok" }))} style={{ fontWeight: "600" }}>
                      Put on today&apos;s queue
                    </Act>
                  )}
                  <Act onClick={() => setEditing("queue")} style={{ fontWeight: "600" }} aria-label="Change today's queue">
                    Change
                  </Act>
                </>
              )}
            </div>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
              {editing === "leave" ? (
                <form
                  style={{ flex: 1, display: "flex", gap: 8, alignItems: "end" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = String(new FormData(e.currentTarget).get("leave")).trim();
                    update({ leaveUntil: v }, v ? `${sel.name} is on leave till ${v}` : `${sel.name} is seeing patients`);
                    setEditing("");
                  }}
                >
                  <label className="lbl" style={{ fontSize: 13, flex: 1 }}>
                    On leave till (leave empty if working)
                    <Inp name="leave" defaultValue={sel.leaveUntil} placeholder="For example: 1 Dec" style={{ height: 44 }} />
                  </label>
                  <button className="btn ink sm" type="submit">
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
                    Leave
                    <br />
                    <span className="muted" style={{ fontSize: "14px" }}>
                      {sel.leaveUntil ? `On leave till ${sel.leaveUntil}` : "Seeing patients"}
                    </span>
                  </span>
                  <Act onClick={() => setEditing("leave")} style={{ fontWeight: "600" }} aria-label="Change leave">
                    Change
                  </Act>
                </>
              )}
            </div>
          </div>
          <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
            Only qualifications your council recognises are shown. Fees are flat; no discounts or offers for consultations.
          </div>
        </section>
      </div>
    </>
  );
}

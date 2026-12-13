"use client";

import { useState } from "react";
import { useHydrated } from "@/components/motion/use-motion-allowed";
import { Icon, Inp, Seg, SEG_STYLE, Switch, toast } from "@/ui/vm";
import { canBluetooth, canUsb, connectBluetooth, connectUsb, isAndroid, printDocument, setPrintSettings, testDoc, usePrintSettings, type PrintMode } from "@/features/print/web";
import type { Paper } from "@/features/print/receipt";

const PAPERS: { id: Paper; name: string }[] = [
  { id: "58", name: "58 mm" },
  { id: "80", name: "80 mm" },
  { id: "a4", name: "A4" }
];

/** Printer and bills: paper, how to reach the printer, automatic bills and kitchen tickets. */
export function PrinterSettings() {
  const s = usePrintSettings();
  const ready = useHydrated();
  const [busy, setBusy] = useState(false);
  // Which ways this browser can print, known only on the device.
  const modes: { id: PrintMode; name: string; sub: string; ok: boolean }[] = [
    { id: "browser", name: "Print dialog", sub: "Any printer with a driver, A4, or Save as PDF", ok: true },
    { id: "bluetooth", name: "Bluetooth receipt printer", sub: "Straight from Chrome, no dialog. Most new 58 and 80 mm printers", ok: ready && canBluetooth() },
    { id: "usb", name: "USB receipt printer", sub: "Straight from Chrome on a computer, or an Android phone with an OTG cable", ok: ready && canUsb() },
    { id: "rawbt", name: "RawBT app", sub: "Android, for older Bluetooth printers. Install RawBT from Play Store and pair the printer there", ok: ready && isAndroid() }
  ];
  const thermal = s.paper !== "a4";

  const connect = async () => {
    setBusy(true);
    try {
      const name = s.mode === "usb" ? await connectUsb() : await connectBluetooth();
      toast(`${name} connected`, { tone: "ok" });
    } catch (e) {
      const msg = (e as Error).message;
      if (!/cancel|chosen|selected/i.test(msg)) toast(msg, { tone: "bad", ms: 6000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 18, marginTop: 16, paddingBottom: 24 }}>
      <div className="lbl">
        Paper
        <Seg items={PAPERS.map((p) => p.name)} index={PAPERS.findIndex((p) => p.id === s.paper)} onChange={(i) => setPrintSettings({ paper: PAPERS[i].id })} label="Paper" {...SEG_STYLE} />
        <span className="hint">{s.paper === "58" ? "Small receipt rolls, 2 inch" : s.paper === "80" ? "Wide receipt rolls, 3 inch" : "Office printers and PDF"}</span>
      </div>

      <div className="lbl">
        How this device prints
        <div style={{ display: "grid", gap: 8 }}>
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              className="card"
              aria-pressed={s.mode === m.id}
              disabled={!m.ok || (!thermal && m.id !== "browser")}
              onClick={() => setPrintSettings({ mode: m.id })}
              style={{ padding: "12px 14px", textAlign: "left", display: "grid", gap: 2, borderColor: s.mode === m.id ? "#000" : undefined, boxShadow: s.mode === m.id ? "inset 0 0 0 1px #000" : undefined, opacity: !m.ok || (!thermal && m.id !== "browser") ? 0.5 : 1, fontWeight: 400 }}
            >
              <span style={{ fontWeight: 600 }}>{m.name}</span>
              <span className="muted" style={{ fontSize: 14 }}>
                {!m.ok && m.id !== "browser" ? "Not available in this browser" : !thermal && m.id !== "browser" ? "For receipt paper only" : m.sub}
              </span>
            </button>
          ))}
        </div>
      </div>

      {thermal && (s.mode === "bluetooth" || s.mode === "usb") && (
        <div className="panel" style={{ padding: "12px 14px", display: "flex", gap: 12, alignItems: "center" }}>
          <Icon name="print" size={22} />
          <span style={{ flex: 1, fontSize: 15 }}>{s.printerName ? `${s.printerName}` : "No printer connected yet"}</span>
          <button type="button" className={`btn out sm${busy ? " busy" : ""}`} onClick={() => void connect()}>
            {s.printerName ? "Change" : "Connect"}
          </button>
        </div>
      )}

      <button type="button" className="btn out" onClick={() => void printDocument(testDoc())}>
        Print a test page
      </button>

      <hr className="rule" />
      <Row label="Print the bill when it is saved" hint="Counter bills print by themselves" on={s.autoBill} set={(v) => setPrintSettings({ autoBill: v })} />
      <Row label="Kitchen tickets on this device" hint="A ticket with the token and items when an order is accepted or a counter bill is saved" on={s.kitchen} set={(v) => setPrintSettings({ kitchen: v })} />
      <Row label="UPI QR on unpaid bills" hint="Customers scan the bill to pay your UPI ID" on={s.payQr} set={(v) => setPrintSettings({ payQr: v })} />
      <div className="lbl">
        Copies of each bill
        <Seg items={["One", "Two"]} index={s.copies - 1} onChange={(i) => setPrintSettings({ copies: (i + 1) as 1 | 2 })} label="Copies" {...SEG_STYLE} />
      </div>
      <label className="lbl">
        Last line of the bill
        <Inp value={s.footer} maxLength={80} placeholder="Thank you, visit again" onChange={(e) => setPrintSettings({ footer: e.target.value })} />
      </label>
    </div>
  );
}

function Row({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <div style={{ flex: 1 }}>
        <p style={{ fontWeight: 600 }}>{label}</p>
        <p className="muted" style={{ fontSize: 14 }}>
          {hint}
        </p>
      </div>
      <Switch on={on} onChange={set} label={label} />
    </div>
  );
}

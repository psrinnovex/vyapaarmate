"use client";

import { useSyncExternalStore } from "react";
import { toast } from "@/ui/vm";
import { DOTS, drawDoc, escposFromCanvas } from "./escpos";
import { toHtml } from "./html";
import type { Paper, PrintDoc } from "./receipt";
import { localKey } from "../sync/demo-scope";

/**
 * Printing on this device, set in Printer and bills (each counter keeps its own printer):
 * - "browser": the system print dialog, for any printer with a driver, A4, or Save as PDF;
 * - "bluetooth": a Bluetooth (BLE) receipt printer straight from Chrome, no dialog;
 * - "usb": a USB receipt printer straight from Chrome on a computer or an Android phone;
 * - "rawbt": the free RawBT app on Android, for classic Bluetooth printers Chrome can't reach.
 * Thermal modes print the bill as a picture, so every Indian script prints.
 */

export type PrintMode = "browser" | "bluetooth" | "usb" | "rawbt";

export interface PrintSettings {
  paper: Paper;
  mode: PrintMode;
  /** Print the bill by itself when a counter bill is saved. */
  autoBill: boolean;
  /** Print a kitchen ticket when an order is accepted or billed (on this device). */
  kitchen: boolean;
  copies: 1 | 2;
  footer: string;
  /** A UPI QR on bills that are not paid yet. */
  payQr: boolean;
  /** The printer this device used last, to show its name. */
  printerName: string | null;
}

const KEY = localKey("vm.print.v1");
export const DEFAULT_PRINT: PrintSettings = { paper: "80", mode: "browser", autoBill: false, kitchen: false, copies: 1, footer: "", payQr: true, printerName: null };

let cache: PrintSettings | null = null;
const listeners = new Set<() => void>();

export function printSettings(): PrintSettings {
  if (cache) return cache;
  try {
    cache = { ...DEFAULT_PRINT, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<PrintSettings>) };
  } catch {
    cache = { ...DEFAULT_PRINT };
  }
  return cache;
}

export function setPrintSettings(patch: Partial<PrintSettings>) {
  cache = { ...printSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Private mode: the setting lasts for this visit.
  }
  listeners.forEach((l) => l());
}

export function usePrintSettings(): PrintSettings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    printSettings,
    () => DEFAULT_PRINT
  );
}

// ---------------------------------------------------------------- the browser's print dialog

/** Prints HTML through a hidden frame, so the app's own page and styles are not involved. */
function printHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    const done = () => {
      window.setTimeout(() => frame.remove(), 1000);
      resolve();
    };
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) return done();
      // Fonts and the QR image settle before the dialog opens.
      const fonts = (win.document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
      void (fonts?.ready ?? Promise.resolve()).then(() => {
        win.focus();
        win.addEventListener("afterprint", done, { once: true });
        win.print();
        // Some browsers never send afterprint; the frame goes anyway.
        window.setTimeout(done, 60_000);
      });
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

// ---------------------------------------------------------------- thermal printers

type BleChar = { properties: { write: boolean; writeWithoutResponse: boolean }; writeValue(v: BufferSource): Promise<void>; writeValueWithoutResponse?(v: BufferSource): Promise<void> };
type BleDevice = { name?: string; gatt?: { connected: boolean; connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<BleChar[]> }[]> }> } };
type NavBle = { bluetooth?: { requestDevice(o: unknown): Promise<BleDevice>; getDevices?(): Promise<BleDevice[]> } };
type UsbEndpoint = { direction: "in" | "out"; type: string; endpointNumber: number };
type UsbDevice = {
  productName?: string;
  opened: boolean;
  open(): Promise<void>;
  configuration: { interfaces: { interfaceNumber: number; alternate: { interfaceClass: number; endpoints: UsbEndpoint[] } }[] } | null;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  transferOut(ep: number, data: BufferSource): Promise<unknown>;
};
type NavUsb = { usb?: { requestDevice(o: unknown): Promise<UsbDevice>; getDevices(): Promise<UsbDevice[]> } };

/** Services receipt printers use for their write characteristic (Bluetooth Low Energy). */
const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb"
];

let bleWriter: BleChar | null = null;
let bleDevice: BleDevice | null = null;
let usbDevice: { device: UsbDevice; endpoint: number } | null = null;

export const canBluetooth = () => typeof navigator !== "undefined" && !!(navigator as unknown as NavBle).bluetooth;
export const canUsb = () => typeof navigator !== "undefined" && !!(navigator as unknown as NavUsb).usb;
export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

async function bleConnect(device: BleDevice): Promise<BleChar> {
  const server = await device.gatt!.connect();
  for (const service of await server.getPrimaryServices()) {
    for (const ch of await service.getCharacteristics()) if (ch.properties.writeWithoutResponse || ch.properties.write) return ch;
  }
  throw new Error("This printer doesn't take print jobs over Bluetooth Low Energy. Try the RawBT app on Android, or USB");
}

/** Picks a Bluetooth printer (needs a tap: the browser shows its own list). */
export async function connectBluetooth(): Promise<string> {
  const nav = navigator as unknown as NavBle;
  if (!nav.bluetooth) throw new Error("This browser can't reach Bluetooth printers. Use Chrome on Android or a computer");
  const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
  bleWriter = await bleConnect(device);
  bleDevice = device;
  const name = device.name || "Bluetooth printer";
  setPrintSettings({ printerName: name, mode: "bluetooth" });
  return name;
}

async function bleWrite(data: Uint8Array) {
  if (!bleWriter || !bleDevice?.gatt?.connected) {
    // Chrome may remember the printer from before; otherwise a tap on Connect is needed.
    const known = (await (navigator as unknown as NavBle).bluetooth?.getDevices?.().catch(() => [])) ?? [];
    const device = bleDevice ?? known.find((d) => d.name === printSettings().printerName) ?? known[0];
    if (!device) throw new Error("Connect the printer in Printer and bills first");
    bleWriter = await bleConnect(device);
    bleDevice = device;
  }
  const w = bleWriter;
  const fast = !!(w.properties.writeWithoutResponse && w.writeValueWithoutResponse);
  let chunk = 180;
  for (let i = 0; i < data.length; ) {
    const part = data.slice(i, i + chunk);
    try {
      if (fast) await w.writeValueWithoutResponse!(part);
      else await w.writeValue(part);
      i += part.length;
      // Cheap printers have small buffers: let them keep up.
      if (fast) await new Promise((r) => setTimeout(r, 12));
    } catch (error) {
      if (chunk > 20) chunk = 20;
      else throw error;
    }
  }
}

async function usbOpen(device: UsbDevice) {
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  const ifaces = device.configuration!.interfaces;
  const iface = ifaces.find((i) => i.alternate.interfaceClass === 7) ?? ifaces.find((i) => i.alternate.endpoints.some((e) => e.direction === "out" && e.type === "bulk"));
  if (!iface) throw new Error("This USB device is not a printer");
  await device.claimInterface(iface.interfaceNumber).catch(() => undefined);
  const ep = iface.alternate.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
  if (!ep) throw new Error("This USB device is not a printer");
  usbDevice = { device, endpoint: ep.endpointNumber };
}

/** Picks a USB printer (needs a tap). */
export async function connectUsb(): Promise<string> {
  const nav = navigator as unknown as NavUsb;
  if (!nav.usb) throw new Error("This browser can't reach USB printers. Use Chrome");
  const device = await nav.usb.requestDevice({ filters: [] });
  await usbOpen(device);
  const name = device.productName || "USB printer";
  setPrintSettings({ printerName: name, mode: "usb" });
  return name;
}

async function usbWrite(data: Uint8Array) {
  if (!usbDevice) {
    const known = (await (navigator as unknown as NavUsb).usb?.getDevices().catch(() => [])) ?? [];
    if (!known[0]) throw new Error("Connect the printer in Printer and bills first");
    await usbOpen(known[0]);
  }
  for (let i = 0; i < data.length; i += 4096) await usbDevice!.device.transferOut(usbDevice!.endpoint, data.slice(i, i + 4096));
}

function toBase64(data: Uint8Array) {
  let s = "";
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Hands the job to the RawBT app (Android), which prints to classic Bluetooth printers. */
function rawbtPrint(data: Uint8Array) {
  window.location.href = `intent:base64,${toBase64(data)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}

// ---------------------------------------------------------------- printing

/**
 * Prints a document with this device's settings. Thermal modes fall back to the print dialog when
 * the printer can't be reached, so a bill is never lost.
 */
export async function printDocument(doc: PrintDoc, opts: { paper?: Paper; copies?: number; dialog?: boolean } = {}) {
  const s = printSettings();
  const paper = opts.paper ?? s.paper;
  const copies = opts.copies ?? doc.copies ?? s.copies;
  const thermal = paper !== "a4" && !opts.dialog && s.mode !== "browser";
  if (thermal) {
    try {
      const bytes = escposFromCanvas(drawDoc(doc, DOTS[paper]), copies);
      if (s.mode === "bluetooth") await bleWrite(bytes);
      else if (s.mode === "usb") await usbWrite(bytes);
      else rawbtPrint(bytes);
      return { ok: true as const, via: s.mode };
    } catch (error) {
      toast(`${(error as Error).message || "The printer didn't answer"}. Opening the print dialog instead`, { tone: "bad", ms: 6000 });
    }
  }
  await printHtml(toHtml(doc, paper));
  return { ok: true as const, via: "browser" as const };
}

/** A small test page for the chosen printer. */
export function testDoc(): PrintDoc {
  const s = printSettings();
  return {
    title: "Test print",
    lines: [
      { t: "text", text: "VyapaarMate", align: "center", size: 2, bold: true },
      { t: "text", text: "Test print", align: "center" },
      { t: "rule" },
      { t: "row", left: "Paper", right: s.paper === "a4" ? "A4" : `${s.paper} mm` },
      { t: "row", left: "Printer", right: s.printerName ?? "Print dialog" },
      { t: "text", text: "శ్రీ సాయి టిఫిన్స్  श्री साई  ಶ್ರೀ ಸಾಯಿ  ஸ்ரீ சாய்", align: "center" },
      { t: "rule", heavy: true },
      { t: "row", left: "Total", right: "₹110.25", bold: true, size: 2 },
      { t: "text", text: "If every line above is clear, bills will print well", align: "center" }
    ]
  };
}

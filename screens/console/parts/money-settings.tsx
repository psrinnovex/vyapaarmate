"use client";

import "@/screens/join/parts/forms.css";
import { useRef, useState } from "react";
import { Act, Icon, Otp, Sheet, toast } from "@/ui/vm";
import { istDate, istTime } from "@/screens/join/parts/checks";
import { Field, FieldError, FormProvider, MonthField, RadioRows, useLocalForm } from "@/screens/join/parts/form";
import { settingsStore } from "./settings-form";
import { useSnapshot } from "@/features/sync/react";
import { syncMode } from "@/features/sync/runtime";
import { isFood } from "@/features/sync/model";
import { OwnerSync, SHOP_ID, useMutate } from "./shop-ops";

const DEMO_CODE = "481920";
const row = { display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" } as const;

/** Owner-only changes ask for the code sent to the owner's phone (demo code shown). */
function CodeCheck({ onDone, label }: { onDone: () => void; label: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <p style={{ fontWeight: 600, marginTop: "4px" }}>Code sent to +91 98490 12345</p>
      <Otp
        length={6}
        height={52}
        fontSize={24}
        label={label}
        error={!!error}
        style={{ marginTop: "8px" }}
        onChange={(code) => {
          if (code.length < 6) return error && setError(null);
          if (code === DEMO_CODE) onDone();
          else setError("That code is not right. Check the message and try again.");
        }}
      />
      {error && <FieldError>{error}</FieldError>}
      <p className="muted" style={{ fontSize: "13px", marginTop: "8px" }}>
        Demo: the code is <b className="num" style={{ color: "#000", fontSize: "16px" }}>{DEMO_CODE}</b>.
      </p>
    </>
  );
}

function useBoardData<T>(key: string, fallback: T): [T, (v: T) => void] {
  const all = settingsStore.use();
  const value = ((all.actions as Record<string, unknown> | undefined)?.[key] as T | undefined) ?? fallback;
  const set = (v: T) => settingsStore.set((cur) => ({ actions: { ...(cur.actions ?? {}), [key]: v } }));
  return [value, set];
}

interface PendingUpi {
  upi: string;
  at: number;
}

/** B44: the UPI ID card, with the business's own UPI ID on real data. */
export function UpiCard() {
  if (syncMode() !== "remote") return <UpiCardView />;
  return (
    <OwnerSync>
      <LiveUpiCard />
    </OwnerSync>
  );
}

interface LiveUpi {
  upi: string;
  name: string;
  /** A UPI ID the team has not checked yet, or null. */
  pending: string | null;
  approved: boolean;
  save: (upi: string) => boolean;
}

/**
 * A real shop's new UPI ID goes through shop.update: an approved shop's waits for the VyapaarMate
 * team to check it (shop.change), as its GSTIN does.
 */
function LiveUpiCard() {
  const shop = useSnapshot().world.shops[SHOP_ID];
  const mutate = useMutate();
  if (!shop) return null;
  const change = shop.pendingChange && !shop.pendingChange.declined ? shop.pendingChange.patch : {};
  const live: LiveUpi = {
    upi: shop.upi ?? "",
    name: shop.name.toUpperCase(),
    pending: "upi" in change ? (change.upi ?? "") : null,
    approved: shop.status === "APPROVED",
    save: (upi) => mutate("shop.update", { shopId: shop.id, patch: { upi } })
  };
  return <UpiCardView live={live} />;
}

/** The demo: a change needs the owner's code and waits 24 hours before it is used. */
function UpiCardView({ live }: { live?: LiveUpi }) {
  const [demoUpi] = useBoardData("upi", "srisaitiffins@demo");
  const current = live ? live.upi : demoUpi;
  const [pending, setPending] = useBoardData<PendingUpi | null>("upiPending", null);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<"id" | "code">("id");
  const { form, reset } = useLocalForm({ upi: "" });
  const next = () => {
    if (!form.validateAll()) return;
    if (!live) return setStage("code");
    if (!live.save(String(form.values.get("upi")).trim())) return;
    setOpen(false);
    toast(live.approved ? "Sent to the VyapaarMate team, customers pay the new UPI ID once they check it" : "Saved, customers pay this UPI ID from now on", { tone: "ok", ms: 4500 });
  };
  return (
    <div className="card" style={{ padding: "14px", marginTop: "8px" }}>
      <div style={{ marginTop: "0px", fontSize: "15px" }}>
        <p style={row}>
          <span className="muted">Business UPI ID</span>
          <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{current || "Not added"}</span>
        </p>
        <p style={row}>
          <span className="muted">Name it shows</span>
          <span style={{ textAlign: "right" }}>{live ? live.name : "SRI SAI TIFFINS"}</span>
        </p>
        {!live && (
          <p style={row}>
            <span className="muted">Checked</span>
            <span style={{ textAlign: "right" }}>24 Nov, ₹1 test</span>
          </p>
        )}
        {live?.pending != null && (
          <p style={row}>
            <span className="muted">Waiting for the team</span>
            <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{live.pending}</span>
          </p>
        )}
        {!live && pending && (
          <p className="arrive" style={{ ...row, background: "#fff1d6", color: "#5c3d00", borderRadius: "8px", padding: "8px 10px", marginTop: "6px", fontSize: "14px" }}>
            <span>
              Changing to <b style={{ overflowWrap: "anywhere" }}>{pending.upi}</b> on {istDate(pending.at + 86_400_000).replace(/ \d{4}$/, "")}, {istTime(pending.at + 86_400_000)}. Staff have been told.
            </span>
            <Act
              style={{ fontWeight: 600, color: "inherit", whiteSpace: "nowrap" }}
              onClick={() => {
                const before = pending;
                setPending(null);
                toast("UPI change cancelled", { action: { label: "Undo", onClick: () => setPending(before) } });
              }}
            >
              Cancel it
            </Act>
          </p>
        )}
      </div>
      <button
        className="btn out sm"
        style={{ marginTop: "10px" }}
        type="button"
        onClick={() => {
          reset({ upi: "" });
          setStage("id");
          setOpen(true);
        }}
      >
        Change UPI ID
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Change UPI ID" dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px" }}>
              Change UPI ID
            </p>
            {stage === "id" ? (
              <>
                <Field
                  name="upi"
                  label="New business UPI ID"
                  check="upi"
                  also={(v) => (v.trim().toLowerCase() === current.toLowerCase() ? "That's the UPI ID you use now." : null)}
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="yourshop@okaxis"
                  hint={live ? (live.approved ? "The VyapaarMate team checks it before customers pay it" : undefined) : "We send ₹1 to it and check the name it comes back with"}
                />
                <button type="button" className="btn signal lg" data-submit onClick={next}>
                  {live ? (live.approved ? "Send for checking" : "Save") : "Send me the code"}
                </button>
              </>
            ) : (
              <CodeCheck
                label="6-digit code to change the UPI ID"
                onDone={() => {
                  setPending({ upi: String(form.values.get("upi")).trim(), at: Date.now() });
                  setOpen(false);
                  toast("Change starts in 24 hours. Every staff member was told.", { tone: "ok", ms: 4500 });
                }}
              />
            )}
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </FormProvider>
      </Sheet>
    </div>
  );
}

const GST_TYPES = {
  regular: { label: "Registered, GST 5%", bills: "Tax invoice, CGST and SGST 2.5% each", bps: 500 },
  regular18: { label: "Registered, GST 18%", bills: "Tax invoice, CGST and SGST 9% each", bps: 1800 },
  composition: { label: "Composition scheme", bills: "Bill of supply, no GST charged to customers", bps: 0 },
  none: { label: "Not registered", bills: "Bill, no GST charged", bps: 0 }
} as const;
type GstType = keyof typeof GST_TYPES;
const gstTypeOf = (gstin: string, bps: number): GstType => (!gstin.trim() ? "none" : bps === 0 ? "composition" : bps === 1800 ? "regular18" : "regular");

interface LiveGst {
  gstin: string;
  bps: number;
  /** A GSTIN the team has not checked yet, or null. */
  pending: string | null;
  approved: boolean;
  food: boolean;
  save: (patch: { gstin?: string; gstBps?: number }) => boolean;
}

/** B43: GST type card with its change sheet; on real data, the shop's own GSTIN and the rate its bills charge. */
export function GstCard() {
  if (syncMode() !== "remote") return <GstCardView />;
  return (
    <OwnerSync>
      <LiveGstCard />
    </OwnerSync>
  );
}

function LiveGstCard() {
  const shop = useSnapshot().world.shops[SHOP_ID];
  const mutate = useMutate();
  if (!shop) return null;
  const change = shop.pendingChange && !shop.pendingChange.declined ? shop.pendingChange.patch : {};
  const live: LiveGst = {
    gstin: shop.gstin ?? "",
    bps: shop.gstBps,
    pending: "gstin" in change ? (change.gstin ?? "") : null,
    approved: shop.status === "APPROVED",
    food: shop.kind === "tiffin" || shop.kind === "kitchen",
    save: (patch) => mutate("shop.update", { shopId: shop.id, patch })
  };
  return <GstCardView live={live} />;
}

function GstCardView({ live }: { live?: LiveGst }) {
  const [board, setBoard] = useBoardData<{ type: GstType; gstin: string }>("gst", { type: "regular", gstin: "37ABCDE1234F1ZZ" });
  const gst = live ? { type: gstTypeOf(live.gstin, live.bps), gstin: live.gstin } : board;
  const [open, setOpen] = useState(false);
  const { form, vals, reset } = useLocalForm({ type: gst.type as string, gstin: gst.gstin });
  const save = () => {
    if (!form.validateAll()) return;
    const type = vals.type as GstType;
    const next = { type, gstin: type === "none" ? "" : String(vals.gstin).trim().toUpperCase() };
    if (live) {
      const patch: { gstin?: string; gstBps?: number } = {};
      if (next.gstin !== live.gstin) patch.gstin = next.gstin;
      if (type !== "none" && GST_TYPES[type].bps !== live.bps) patch.gstBps = GST_TYPES[type].bps;
      if (!Object.keys(patch).length) return setOpen(false);
      if (!live.save(patch)) return;
      setOpen(false);
      toast(patch.gstin !== undefined && live.approved ? "Sent to the VyapaarMate team, bills use the new GSTIN once they check it" : "Saved, new bills use this from now on", { tone: "ok" });
      return;
    }
    const before = board;
    setBoard(next);
    setOpen(false);
    toast("Saved, new bills use this from now on", { tone: "ok", action: { label: "Undo", onClick: () => setBoard(before) } });
  };
  const t = GST_TYPES[gst.type];
  return (
    <div className="card" style={{ padding: "14px", marginTop: "8px" }}>
      <div style={{ marginTop: "0px", fontSize: "15px" }}>
        <p style={row}>
          <span className="muted">GST type</span>
          <span key={t.label} className="flash" style={{ textAlign: "right" }}>
            {t.label}
          </span>
        </p>
        {gst.type !== "none" && (
          <p style={row}>
            <span className="muted">GSTIN</span>
            <span style={{ textAlign: "right" }}>{gst.gstin}</span>
          </p>
        )}
        {live?.pending != null && (
          <p style={row}>
            <span className="muted">Waiting for the team</span>
            <span style={{ textAlign: "right" }}>{live.pending ? `GSTIN ${live.pending}` : "Remove the GSTIN"}</span>
          </p>
        )}
        <p style={row}>
          <span className="muted">Bills say</span>
          <span style={{ textAlign: "right" }}>{t.bills}</span>
        </p>
        {(live ? live.food && gst.type !== "none" : true) && (
          <p style={row}>
            <span className="muted">Default item code</span>
            <span style={{ textAlign: "right" }}>SAC 996331</span>
          </p>
        )}
      </div>
      <button
        className="btn out sm"
        style={{ marginTop: "10px" }}
        type="button"
        onClick={() => {
          reset({ type: gst.type, gstin: gst.gstin });
          setOpen(true);
        }}
      >
        Change GST type
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Change GST type" dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px" }}>
              Change GST type
            </p>
            <RadioRows
              name="type"
              label="GST type"
              defaultValue="regular"
              options={[
                { value: "none", label: "Not registered for GST" },
                { value: "composition", label: "Composition scheme, no GST on bills" },
                { value: "regular", label: "Registered, regular GST 5%" },
                { value: "regular18", label: "Registered, GST 18%, like a restaurant in a hotel with rooms over ₹7,500" }
              ]}
            />
            {vals.type !== "none" && <Field name="gstin" label="GSTIN" check="gstin" transform="upper" maxLength={15} validPost={<span className="chip ok">Checked</span>} />}
            <p className="muted" style={{ fontSize: "14px" }}>
              {live?.approved ? "A new GSTIN waits for the VyapaarMate team to check it, bills already sent keep their wording" : "Bills already sent keep their wording, ask your accountant if you are unsure"}
            </p>
            <button type="button" className="btn signal lg" data-submit onClick={save}>
              Save GST type
            </button>
          </div>
        </FormProvider>
      </Sheet>
    </div>
  );
}

/**
 * B43: the FSSAI card, only where FSSAI applies: a food shop, or a shop that gave a number (a kirana).
 * Salons, clinics and other businesses never see it.
 */
export function FssaiCard() {
  if (syncMode() !== "remote") return <FssaiCardView />;
  return (
    <OwnerSync>
      <LiveFssaiCard />
    </OwnerSync>
  );
}

function LiveFssaiCard() {
  const shop = useSnapshot().world.shops[SHOP_ID];
  if (!shop || (!isFood(shop.kind) && !shop.fssai)) return null;
  return <FssaiCardView />;
}

/** Uploading the renewed certificate clears the warning. */
function FssaiCardView() {
  const [renewed, setRenewed] = useBoardData<{ name: string; validTo: string } | null>("fssai", null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const { form, reset } = useLocalForm({ validTo: "" });
  const save = () => {
    const ok = form.validateAll();
    if (!file) setFileError("Choose the renewed certificate (photo or PDF).");
    if (!ok || !file) return;
    setRenewed({ name: file.name, validTo: String(form.values.get("validTo")) });
    setOpen(false);
    toast("Renewed licence added. Your page shows the new date.", { tone: "ok" });
  };
  return (
    <>
      <div className={renewed ? "card" : "slip"} style={{ padding: "14px", marginTop: "12px" }}>
        <p style={{ display: "flex", justifyContent: "space-between" }}>
          <b>FSSAI registration</b>
          {renewed ? <span className="chip ok arrive">Valid</span> : <span className="chip bad">Expires in 30 days</span>}
        </p>
        <p style={{ fontSize: "14px", marginTop: "4px" }}>
          No. 10019022000123, valid till {renewed ? renewed.validTo : "26 Dec 2026"}. It shows on your shop page and bills.
        </p>
        <button
          className={`btn ${renewed ? "out" : "signal"} sm`}
          style={{ marginTop: "10px" }}
          type="button"
          onClick={() => {
            reset({ validTo: "" });
            setFile(null);
            setFileError(null);
            setOpen(true);
          }}
        >
          {renewed ? "Replace certificate" : "Upload renewed certificate"}
        </button>
        <Sheet open={open} onClose={() => setOpen(false)} label="Upload renewed FSSAI certificate" dialog>
          <FormProvider form={form}>
            <div data-form style={{ display: "grid", gap: "12px" }}>
              <p className="d" style={{ fontSize: "24px" }}>
                Renewed FSSAI certificate
              </p>
              <button type="button" className="card row-btn" style={{ padding: "14px", display: "flex", gap: "12px", alignItems: "center" }} onClick={() => input.current?.click()}>
                <Icon name={file ? "doc" : "upload"} size={22} />
                <span style={{ flex: 1 }}>{file ? `${file.name}, ${(file.size / 1048576).toFixed(1)} MB` : "Choose a photo or PDF, up to 5 MB"}</span>
                {file && <span className="chip ok">Added</span>}
              </button>
              {fileError && <FieldError>{fileError}</FieldError>}
              <input
                ref={input}
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 5 * 1048576) return setFileError("Choose a file up to 5 MB.");
                  setFileError(null);
                  setFile(f);
                }}
              />
              <MonthField name="validTo" label="Valid till" check="validTo" />
              <button type="button" className="btn signal lg" data-submit onClick={save}>
                Add certificate
              </button>
            </div>
          </FormProvider>
        </Sheet>
      </div>
      <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
        If it expires, your shop page shows &quot;FSSAI renewal pending&quot; until you upload the new one. Orders keep working.
      </div>
    </>
  );
}

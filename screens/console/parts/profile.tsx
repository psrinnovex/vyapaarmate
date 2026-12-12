"use client";

import { useRef, useState } from "react";
import { Act, Icon, Photo, Seg, SEG_STYLE, Sheet, toast, UploadVeil, usePhotoUpload } from "@/ui/vm";
import { ownerKey, syncMode } from "@/features/sync/runtime";
import { BUSINESS } from "@/features/sync/business";
import { CHECKS } from "@/screens/join/parts/checks";
import { Field, FormProvider, HoursField, useLocalForm } from "@/screens/join/parts/form";
import { transliterate } from "@/features/i18n/translit";
import { withShop } from "@/screens/join/parts/join";
import { useBoard, useBoardShop } from "./settings-form";

const tile = { flex: "1", height: "90px", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: "13px", fontWeight: "600", border: 0, font: "inherit", color: "inherit", cursor: "pointer", overflow: "hidden", position: "relative" } as const;

async function shrink(file: File, max = 480) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / img.width);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Slot = "logo" | "front" | "extra";
const FIELD: Record<Slot, string> = { logo: "photoLogo", front: "photoFront", extra: "photoExtra" };

/**
 * Shop photos: the logo (shown beside the shop's name everywhere), the front of the shop and one
 * more. Tap a tile to pick a picture; it shows at once and saves with the page.
 */
export function PhotoTiles() {
  const board = useBoard();
  const input = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState<Slot>("logo");
  const remote = syncMode() === "remote";
  const uploads = {
    logo: usePhotoUpload("shop-logo", BUSINESS),
    front: usePhotoUpload("shop-cover", BUSINESS),
    extra: usePhotoUpload("shop-photo", BUSINESS)
  };
  const pick = (s: Slot) => {
    setSlot(s);
    input.current?.click();
  };
  const tileFor = (s: Slot, icon: "image" | "plus" | "store", label: string, square?: boolean) => {
    const src = board.get(FIELD[s]) as string | undefined;
    const up = uploads[s];
    const busy = up.state.status === "uploading" || up.state.status === "failed";
    return (
      <div style={{ display: "grid", gap: 4, flex: square ? "0 0 90px" : "1", minWidth: 0 }}>
        <button type="button" className="panel" style={{ ...tile, width: "100%" }} onClick={() => pick(s)} aria-label={src ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}>
          {busy ? (
            <img src={up.state.preview ?? ""} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          ) : src ? (
            <Photo value={src} alt="" sizes="200px" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
          ) : (
            <span style={{ display: "grid", justifyItems: "center", gap: 4, padding: "0 6px", textAlign: "center", lineHeight: 1.2 }}>
              <Icon name={icon} size={20} />
              {label}
            </span>
          )}
          <UploadVeil state={up.state} onRetry={() => void up.retry().then((ref) => ref && board.set(FIELD[s], ref))} />
        </button>
        {src && !busy && (
          <Act style={{ fontSize: 13, fontWeight: 600, justifySelf: "start" }} onClick={() => board.set(FIELD[s], "")} aria-label={`Remove ${label.toLowerCase()}`}>
            Remove
          </Act>
        )}
      </div>
    );
  };
  return (
    <>
      <div style={{ display: "flex", gap: "10px", marginTop: "6px", alignItems: "flex-start" }}>
        {tileFor("logo", "store", "Logo", true)}
        {tileFor("front", "image", "Front of shop")}
        {tileFor("extra", "plus", "Add photo")}
      </div>
      <p className="hint" style={{ marginTop: 6 }}>
        Your logo shows beside your shop&apos;s name on your page, bills and the console
      </p>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (!file.type.startsWith("image/")) return toast("Choose a photo (JPG, PNG or WebP)", { tone: "bad" });
          if (file.size > 15 * 1024 * 1024) return toast("Choose a photo up to 15 MB", { tone: "bad" });
          if (remote) {
            const ref = await uploads[slot].upload(file);
            if (ref) board.set(FIELD[slot], ref);
            return;
          }
          board.set(FIELD[slot], await shrink(file, slot === "logo" ? 320 : 480));
        }}
      />
    </>
  );
}

const SUNDAY = ["Usual hours", "Own hours", "Closed"];

/**
 * Opening hours, shown from the page's answers, edited in a sheet with time pickers and saved with
 * the page (on the shop, so customers see them). Sunday can follow the other days or be closed.
 */
export function HoursRow({ name, label, defaultValue, editable = true, sunday = false }: { name: string; label: string; defaultValue: string; editable?: boolean; sunday?: boolean }) {
  const board = useBoard();
  const value = (board.get(name) as string | undefined) ?? defaultValue;
  const [open, setOpen] = useState(false);
  const modeOf = (v: string) => (!sunday ? 1 : !v.trim() ? 0 : /^closed$/i.test(v.trim()) ? 2 : 1);
  const { form, vals, reset } = useLocalForm({ hours: modeOf(value) === 1 ? value : "", mode: modeOf(value) });
  const mode = Number(vals.mode);
  const done = () => {
    if (!form.validateAll()) return;
    board.set(name, mode === 0 ? "" : mode === 2 ? "Closed" : String(form.values.get("hours") ?? ""));
    setOpen(false);
  };
  const shown = sunday && !value.trim() ? "Same as usual hours" : value || "Not set yet";
  return (
    <>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        {label}
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {shown}
        </span>
      </span>
      {editable && (
        <Act
          style={{ fontWeight: "600" }}
          onClick={() => {
            reset({ hours: modeOf(value) === 1 ? value : "", mode: modeOf(value) });
            setOpen(true);
          }}
        >
          Edit
        </Act>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} label={`${label} hours`} dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px" }}>
              {label}
            </p>
            {sunday && <Seg label={`${label} hours`} items={SUNDAY} index={mode} onChange={(i) => form.values.set("mode", i)} {...SEG_STYLE} />}
            {mode === 1 && <HoursField name="hours" label="Open" />}
            <button type="button" className="btn signal lg" data-submit onClick={done}>
              Done
            </button>
          </div>
        </FormProvider>
      </Sheet>
    </>
  );
}

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** Holidays: add a closed day; remove one by tapping it. */
export function HolidaysRow() {
  const board = useBoard();
  // A real shop starts with no holidays; the demo shop shows Christmas as an example.
  const list = (board.get("holidays") as string[] | undefined) ?? (syncMode() === "remote" ? [] : ["2026-12-25"]);
  const [open, setOpen] = useState(false);
  const { form, reset } = useLocalForm({ day: "" });
  const add = () => {
    if (!form.validateAll()) return;
    const day = String(form.values.get("day"));
    board.set("holidays", [...new Set([...list, day])].sort());
    setOpen(false);
  };
  return (
    <>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        Holidays
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {list.length ? (
            <>
              Closed{" "}
              {list.map((d, i) => (
                <span key={d}>
                  {i > 0 && ", "}
                  <Act style={{ color: "inherit" }} title="Remove this day" aria-label={`Remove ${shortDate.format(new Date(`${d}T12:00:00`))}`} onClick={() => board.set("holidays", list.filter((x) => x !== d))}>
                    {shortDate.format(new Date(`${d}T12:00:00`))}
                  </Act>
                </span>
              ))}
            </>
          ) : (
            "None planned"
          )}
        </span>
      </span>
      <Act
        style={{ fontWeight: "600" }}
        onClick={() => {
          reset({ day: "" });
          setOpen(true);
        }}
      >
        Add
      </Act>
      <Sheet open={open} onClose={() => setOpen(false)} label="Add a holiday" dialog>
        <FormProvider form={form}>
          <div data-form style={{ display: "grid", gap: "12px" }}>
            <p className="d" style={{ fontSize: "24px" }}>
              Add a holiday
            </p>
            <Field name="day" label="Closed on" type="date" check={(v) => (!v ? "Choose a day." : CHECKS.required(v))} hint="Customers can't order for that day; your page says Closed." />
            <button type="button" className="btn signal lg" data-submit onClick={add}>
              Add holiday
            </button>
          </div>
        </FormProvider>
      </Sheet>
    </>
  );
}

const SCRIPT_NAME = { te: "Telugu", kn: "Kannada", hi: "Hindi" } as const;
const CHANGE_LABEL: Record<string, string> = { name: "Shop name", local: "Name in your language", legalName: "Legal name", address: "Address", area: "Area", city: "City", phone: "Phone", upi: "UPI ID", gstin: "GSTIN", fssai: "FSSAI" };

/**
 * The shop's name, its name in the signboard script and its address. Once the team has approved the
 * shop these show as checked, locked fields; "Ask to change" opens them, and a saved change waits for
 * the team before customers see it. The local-language name is written from the shop name (on the
 * device, features/i18n/translit) and stays locked unless the owner fixes its spelling.
 */
export function ShopDetails() {
  const board = useBoard();
  const shop = useBoardShop();
  const approved = shop?.status === "APPROVED";
  const [editing, setEditing] = useState(false);
  const [fixLocal, setFixLocal] = useState(false);
  const locked = approved && !editing;
  const script = shop?.script ?? "te";
  const pending = shop?.pendingChange ?? null;
  // Once a change is sent, the fields lock again while the team checks it.
  const askedAt = pending?.at;
  const [seenAt, setSeenAt] = useState(askedAt);
  if (askedAt !== seenAt) {
    setSeenAt(askedAt);
    if (askedAt) setEditing(false);
  }
  const field = { labelStyle: { marginTop: "10px" }, style: { height: "44px", gap: "8px" } } as const;
  const lock = locked ? <Icon name="lock" size={16} /> : undefined;

  const withdraw = () =>
    void withShop(ownerKey(), BUSINESS, (client) => client.mutate("shop.change", { shopId: BUSINESS, decision: "WITHDRAWN" }).ok).then((ok) =>
      toast(ok ? "Change withdrawn" : "Couldn't withdraw it. Check your connection and try again", { tone: ok ? "ok" : "bad" })
    );

  return (
    <div style={{ marginTop: "12px" }}>
      {pending && !pending.declined && (
        <div className="panel" role="status" style={{ padding: "12px 14px", display: "grid", gap: "6px", fontSize: "14px" }}>
          <p style={{ fontWeight: 600 }}>Waiting for the VyapaarMate team to check</p>
          {Object.entries(pending.patch).map(([k, v]) => (
            <p key={k}>
              <span className="muted">{CHANGE_LABEL[k] ?? k}: </span>
              {String(v)}
            </p>
          ))}
          <Act onClick={withdraw} style={{ justifySelf: "start", fontWeight: 600 }}>
            Withdraw this change
          </Act>
        </div>
      )}
      {pending?.declined && (
        <div className="panel" role="status" style={{ padding: "12px 14px", fontSize: "14px", background: "#fde7e7" }}>
          <p style={{ fontWeight: 600 }}>The team couldn&apos;t accept your last change</p>
          <p>{pending.note}</p>
        </div>
      )}
      {locked && (
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: pending ? "12px" : 0 }}>
          <p className="muted" style={{ fontSize: "14px", flex: 1 }}>
            Checked by the VyapaarMate team. A change goes to the team before customers see it
          </p>
          <button type="button" className="btn out sm" onClick={() => setEditing(true)}>
            Ask to change
          </button>
        </div>
      )}
      <Field
        name="name"
        label="Shop name"
        check="name"
        placeholder="Sri Sai Tiffins"
        type="text"
        autoComplete="organization"
        readOnly={locked}
        post={lock}
        {...field}
        onValue={(v) => {
          if (!fixLocal) board.set("local", transliterate(v, script));
        }}
      />
      <Field
        name="local"
        label="Name in your language"
        placeholder={transliterate("Sri Sai Tiffins", script)}
        className="sign"
        readOnly={locked || !fixLocal}
        post={locked || !fixLocal ? <Icon name="lock" size={16} /> : undefined}
        hint={
          locked ? undefined : fixLocal ? (
            `Type it the way your signboard spells it in ${SCRIPT_NAME[script]}`
          ) : (
            <>
              Written from your shop name in {SCRIPT_NAME[script]}.{" "}
              <Act onClick={() => setFixLocal(true)} style={{ fontWeight: 600 }}>
                Fix the spelling
              </Act>
            </>
          )
        }
        {...field}
      />
      <Field name="address" label="Address" check="address" placeholder="Shop 4, MG Road, Benz Circle, Vijayawada" type="text" autoComplete="street-address" readOnly={locked} post={lock} {...field} />
    </div>
  );
}

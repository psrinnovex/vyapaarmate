"use client";

import { useRef, useState } from "react";
import { Act, Icon, Photo, Sheet, toast, UploadVeil, usePhotoUpload } from "@/ui/vm";
import { syncMode } from "@/features/sync/runtime";
import { BUSINESS } from "@/features/sync/business";
import { CHECKS } from "@/screens/join/parts/checks";
import { Field, FormProvider, useLocalForm } from "@/screens/join/parts/form";
import { useBoard } from "./settings-form";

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

export function MapAct() {
  return (
    <Act style={{ fontWeight: "600" }} onClick={() => toast("Dropping the map pin works in the phone app. Customers see the address as written.", { tone: "info", ms: 4500 })}>
      Map
    </Act>
  );
}

/** Mon to Sat hours: shown from the page's answers, edited in a sheet, saved with the page. */
export function HoursRow({ name, label, defaultValue, editable = true }: { name: string; label: string; defaultValue: string; editable?: boolean }) {
  const board = useBoard();
  const value = (board.get(name) as string | undefined) ?? defaultValue;
  const [open, setOpen] = useState(false);
  const [morning, evening] = value.split(", ");
  const { form, reset } = useLocalForm({ morning: morning ?? "", evening: evening ?? "" });
  const done = () => {
    if (!form.validateAll()) return;
    const m = String(form.values.get("morning") ?? "").trim();
    const e = String(form.values.get("evening") ?? "").trim();
    board.set(name, e ? `${m}, ${e}` : m);
    setOpen(false);
  };
  return (
    <>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
        {label}
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {value}
        </span>
      </span>
      {editable && (
        <Act
          style={{ fontWeight: "600" }}
          onClick={() => {
            reset({ morning: morning ?? "", evening: evening ?? "" });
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
            <Field name="morning" label="Open" check={(v) => (v.trim().length < 3 ? "Write the hours, like 6:30 to 11:30 am." : null)} placeholder="6:30 to 11:30 am" />
            <Field name="evening" label="Open again (optional)" placeholder="5:30 to 10 pm" />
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
  const list = (board.get("holidays") as string[] | undefined) ?? ["2026-12-25"];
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

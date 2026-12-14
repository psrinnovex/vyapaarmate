"use client";

import { useRef, useState } from "react";
import { Icon, PhoneScreen, Sheet, toast } from "@/ui/vm";
import { FieldError } from "./form";
import { fssaiApplies, isFoodKind, joinStore, TitleHead, useStepNav, type DocFile, type JoinData } from "./join";
import { uploadMedia } from "@/features/media/upload";
import { syncMode } from "@/features/sync/runtime";

const MAX = 5 * 1024 * 1024;
/** Pictures and PDFs picked this visit, for the full-size preview. */
const liveUrls = new Map<string, string>();

interface DocRow {
  key: string;
  title: string;
  sub: string;
  needed: boolean;
  skip?: string;
}

function rowsFor(d: JoinData): DocRow[] {
  const clinic = d.kind === "clinic";
  const food = isFoodKind(d.kind);
  const rows: DocRow[] = [
    { key: "pan", title: "PAN card", sub: "A clear photo of the front", needed: true },
    { key: "bank", title: "Bank proof", sub: "Cancelled cheque or a statement page", needed: true }
  ];
  if (clinic) rows.push({ key: "clinic", title: "Clinic registration", sub: "The certificate from your state", needed: !!d.clinicReg.trim(), skip: d.clinicReg.trim() ? undefined : "Not needed: you left the number blank" });
  else if (food) rows.push({ key: "fssai", title: "FSSAI registration", sub: "Needed for food shops", needed: true });
  else if (fssaiApplies(d.kind) && d.fssai.replace(/\D/g, "")) rows.push({ key: "fssai", title: "FSSAI registration", sub: "The certificate for the number you gave", needed: true });
  rows.push({
    key: "gst",
    title: "GST certificate",
    sub: "From the GST portal",
    needed: !clinic && d.gst !== "none",
    skip: clinic ? "Not needed: clinics are exempt" : d.gst === "none" ? "Not needed: you said you're not registered" : undefined
  });
  return rows;
}

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

async function thumbOf(file: File): Promise<string | undefined> {
  if (!file.type.startsWith("image/")) return undefined;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 360 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function DemoPicture({ title }: { title: string }) {
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label={`${title}, sample picture`} style={{ width: "100%", height: "auto", display: "block", borderRadius: "10px", background: "#f2f4f0" }}>
      <rect x="16" y="16" width="288" height="168" rx="12" fill="#fff" stroke="#dfe3dc" />
      <rect x="36" y="40" width="70" height="86" rx="6" fill="#dfe3dc" />
      <rect x="124" y="46" width="150" height="12" rx="6" fill="#c4cbc1" />
      <rect x="124" y="70" width="120" height="10" rx="5" fill="#dfe3dc" />
      <rect x="124" y="92" width="140" height="10" rx="5" fill="#dfe3dc" />
      <text x="36" y="160" fontSize="15" fontFamily="sans-serif" fill="#5b6259">
        {title}, sample (demo)
      </text>
    </svg>
  );
}

/** B06: each document can be picked, previewed, replaced or removed. */
export function DocumentsStep() {
  const d = joinStore.use();
  const go = useStepNav();
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const addButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const rows = rowsFor(d);

  const pick = (key: string) => inputs.current[key]?.click();
  const take = async (key: string, file: File | undefined) => {
    if (!file) return;
    const bad = !/^image\/|^application\/pdf$/.test(file.type)
      ? "Choose a photo (JPG or PNG) or a PDF."
      : file.size > MAX
        ? `This file is ${mb(file.size)}. Choose one up to 5 MB, or take a photo instead.`
        : /aadh?aar/i.test(file.name)
          ? "This looks like an Aadhaar card. We never need Aadhaar; choose the document named here."
          : null;
    setErrors((e) => ({ ...e, [key]: bad }));
    if (bad) return;
    setBusy(key);
    // Real registration: the document goes to private storage now; reviewers open it from there.
    let ref: string | undefined;
    if (syncMode() === "remote") {
      try {
        ref = (await uploadMedia(file, { purpose: "document", label: key })).ref;
      } catch (error) {
        setBusy(null);
        setErrors((e) => ({ ...e, [key]: (error as Error).message }));
        return;
      }
    }
    const thumb = await thumbOf(file);
    const old = liveUrls.get(key);
    if (old) URL.revokeObjectURL(old);
    liveUrls.set(key, URL.createObjectURL(file));
    const doc: DocFile = { name: file.name, size: file.size, type: file.type, thumb, at: Date.now(), ref };
    joinStore.set((cur) => ({ docs: { ...cur.docs, [key]: doc } }));
    setBusy(null);
    toast(`${file.name} added`, { tone: "ok" });
  };
  const remove = (key: string) => {
    const before = d.docs[key];
    joinStore.set((cur) => ({ docs: { ...cur.docs, [key]: null } }));
    setPreview(null);
    toast("Document removed", { action: { label: "Undo", onClick: () => joinStore.set((cur) => ({ docs: { ...cur.docs, [key]: before } })) } });
  };
  const submit = () => {
    const next: Record<string, string | null> = {};
    let first: string | null = null;
    for (const r of rows) {
      const missing = r.needed && !d.docs[r.key];
      next[r.key] = missing ? `Add your ${r.title.replace(/^PAN card$/, "PAN card")} to continue.` : null;
      if (missing && !first) first = r.key;
    }
    setErrors(next);
    if (first) {
      addButtons.current[first]?.focus();
      return;
    }
    go("/join/plan");
  };

  const shown = preview ? rows.find((r) => r.key === preview) : null;
  const shownDoc = preview ? d.docs[preview] : null;
  const live = preview ? liveUrls.get(preview) : undefined;

  return (
    <PhoneScreen
      area="join"
      pad="48px 18px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={submit}>
            Continue
          </button>
        </div>
      }
    >
      <TitleHead back="/join/bank" title="Documents" step={6} />
      <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }}>
        Photos or PDFs, up to 5 MB each.
      </p>
      {rows.map((r) => {
        const doc = d.docs[r.key];
        return (
          <div key={r.key}>
            <div className="card" style={{ padding: "12px 14px", marginTop: "10px", display: "flex", gap: "12px", alignItems: "center", borderColor: errors[r.key] ? "#c21f1f" : undefined }}>
              <span style={{ width: "40px", height: "40px", borderRadius: "10px", background: "#f2f4f0", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
                {doc?.thumb ? <img src={doc.thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Icon name="doc" size={20} />}
              </span>
              {doc ? (
                <button type="button" className="row-btn" style={{ flex: "1", fontSize: "14px", lineHeight: "1.35", minWidth: 0 }} onClick={() => setPreview(r.key)} aria-label={`Preview ${r.title}`}>
                  <b style={{ fontSize: "15px" }}>{r.title}</b>
                  <br />
                  <span className="muted" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {doc.name}, {mb(doc.size)}
                  </span>
                </button>
              ) : (
                <span style={{ flex: "1", fontSize: "14px", lineHeight: "1.35" }}>
                  <b style={{ fontSize: "15px" }}>{r.title}</b>
                  <br />
                  <span className="muted">{r.skip ?? r.sub}</span>
                </span>
              )}
              {doc ? (
                <span className="chip ok">
                  <Icon name="check" size={14} />
                  Added
                </span>
              ) : r.skip ? (
                <span className="chip">Skipped</span>
              ) : (
                <button
                  ref={(el) => {
                    addButtons.current[r.key] = el;
                  }}
                  className={`btn out sm${busy === r.key ? " busy" : ""}`}
                  type="button"
                  onClick={() => pick(r.key)}
                  aria-label={`Add ${r.title}`}
                >
                  <Icon name="upload" size={16} />
                  Add
                </button>
              )}
              <input
                ref={(el) => {
                  inputs.current[r.key] = el;
                }}
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(event) => {
                  void take(r.key, event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </div>
            {errors[r.key] && <FieldError>{errors[r.key]}</FieldError>}
          </div>
        );
      })}
      <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5", background: "#fff1d6", color: "#5c3d00" }}>
        <p style={{ display: "flex", gap: "10px" }}>
          <Icon name="shield" size={18} />
          <span>
            <b>Never upload Aadhaar.</b> We don&apos;t need it, and we delete any we receive.
          </span>
        </p>
      </div>
      <Sheet open={!!preview} onClose={() => setPreview(null)} label={shown ? `${shown.title} preview` : "Preview"} dialog>
        {shown && shownDoc && (
          <>
            <p className="d" style={{ fontSize: "24px" }}>
              {shown.title}
            </p>
            <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
              {shownDoc.name}, {mb(shownDoc.size)}
            </p>
            <div style={{ marginTop: "12px" }}>
              {shownDoc.demo ? (
                <DemoPicture title={shown.title} />
              ) : shownDoc.type.startsWith("image/") && (live || shownDoc.thumb) ? (
                <img src={live ?? shownDoc.thumb} alt={`${shown.title} you added`} style={{ width: "100%", maxHeight: "50dvh", objectFit: "contain", borderRadius: "10px", background: "#f2f4f0" }} />
              ) : (
                <div className="panel" style={{ padding: "18px", display: "flex", gap: "12px", alignItems: "center" }}>
                  <Icon name="doc" size={28} />
                  <span style={{ flex: 1 }}>PDF document</span>
                  {live && (
                    <a className="btn out sm" href={live} target="_blank" rel="noreferrer">
                      Open
                    </a>
                  )}
                </div>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "14px" }}>
              <button type="button" className="btn out" onClick={() => pick(shown.key)}>
                <Icon name="refresh" size={18} />
                Replace
              </button>
              <button type="button" className="btn out" onClick={() => remove(shown.key)}>
                <Icon name="trash" size={18} />
                Remove
              </button>
            </div>
            <button type="button" className="btn ghost" style={{ width: "100%", marginTop: "6px" }} onClick={() => setPreview(null)}>
              Close
            </button>
          </>
        )}
      </Sheet>
    </PhoneScreen>
  );
}

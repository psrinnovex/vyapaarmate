"use client";

import { useRouter } from "@/ui/link";
import { Fragment, useRef, useState, type ChangeEvent } from "react";
import { Icon, Inp, PhoneScreen, Photo, Seg, Sheet, toast, UploadVeil, usePhotoUpload } from "@/ui/vm";
import { syncMode } from "@/features/sync/runtime";
import { becomeOwnerOf } from "@/features/sync/account";
import { photoDataUrl, UploadError } from "@/features/media/upload";
import type { FoodType } from "@/features/sync/model";
import {
  addPasted,
  inDraft,
  itemCount,
  nameProblem,
  newKey,
  paiseOf,
  priceProblem,
  putItem,
  removeItem,
  sectionProblem,
  starterDraft,
  type DraftItem,
  type MenuDraft
} from "@/features/menu-draft";
import { inr } from "./checks";
import { FieldError } from "./form";
import { isFoodKind, joinStore, saveMenuDraft, TitleHead } from "./join";

interface Parsed {
  name: string;
  price: number | null;
  line: string;
  dup: boolean;
}

/** "Idli 2 pcs 40" becomes Idli, 2 pieces at ₹40: the last number on a line is its price. */
export function parseMenu(text: string): Parsed[] {
  const seen = new Set<string>();
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*?)[\s,:-]*(?:₹|rs\.?\s*)?(\d{1,5}(?:\.\d{1,2})?)\s*(?:\/-)?$/i);
      let name = (m ? m[1] : line).trim().replace(/[\s,:-]+$/, "");
      name = name.replace(/\s(\d+)\s*(pcs?|pieces?)$/i, ", $1 pieces");
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const key = name.toLowerCase();
      const dup = seen.has(key);
      seen.add(key);
      return { name, price: m && name ? Math.round(Number(m[2]) * 100) : null, line, dup };
    });
}

const FOODS: FoodType[] = ["VEG", "EGG", "NON_VEG"];
const FOOD_LABEL: Record<FoodType, string> = { VEG: "Veg", EGG: "Egg", NON_VEG: "Non-veg" };
const markClass = (food: FoodType) => (food === "VEG" ? "veg" : food === "EGG" ? "egg" : "nonveg");

/** The FSSAI mark: green dot for veg, red triangle for non-veg, amber triangle for egg. */
function Mark({ food }: { food: FoodType }) {
  return <span className={markClass(food)} role="img" aria-label={FOOD_LABEL[food]} />;
}

const rupees = (paise: number) => (paise / 100).toFixed(paise % 100 ? 2 : 0);

/** Real data: photos go up as the shop's owner, so the first one waits until this person is its owner. */
const owning = new Map<string, Promise<boolean>>();
function asOwner(shopId: string) {
  if (!owning.has(shopId)) owning.set(shopId, becomeOwnerOf(shopId).then((ok) => (ok ? ok : (owning.delete(shopId), false))));
  return owning.get(shopId) as Promise<boolean>;
}

interface Editing {
  sectionKey: string;
  item: DraftItem | null;
  /** Changes each time the sheet opens, so the form starts afresh. */
  n: number;
}

/**
 * B13: the menu, section by section. Each item is added on its own, with its price, its veg, egg or
 * non-veg mark and a photo; a typed or pasted list is still there for a long menu. Everything is
 * kept on this device until the owner adds it to the shop.
 */
export function QuickMenuStep() {
  const data = joinStore.use();
  const router = useRouter();
  const service = data.kind === "salon" || data.kind === "clinic";
  const food = isFoodKind(data.kind);
  const draft: MenuDraft = data.menuDraft ?? starterDraft(service);
  const count = itemCount(draft);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (next: (cur: MenuDraft) => MenuDraft) => joinStore.set((cur) => ({ menuDraft: next(cur.menuDraft ?? starterDraft(service)) }));
  const openItem = (sectionKey: string, item: DraftItem | null) => {
    setEditing((e) => ({ sectionKey, item, n: (e?.n ?? 0) + 1 }));
    setSheetOpen(true);
  };
  const addSection = () => {
    const key = newKey();
    change((d) => ({ sections: [...d.sections, { key, name: "", items: [] }] }));
    setFresh(key);
  };

  const add = async () => {
    setSubmitted(true);
    const named = draft.sections.find((s) => s.items.length && sectionProblem(draft, s.key, s.name));
    if (named) return setError(sectionProblem(draft, named.key, named.name));
    if (!count) return setError(service ? "Add at least one service with its price" : "Add at least one item with its price");
    setError(null);
    setBusy(true);
    let added = count;
    if (data.shopId) {
      const result = await saveMenuDraft(data.shopId, draft, food);
      if (result.error) {
        setBusy(false);
        return setError(result.error);
      }
      added = result.added;
    }
    joinStore.set((cur) => ({ menuAdded: cur.menuAdded + added, menuDraft: null, ready: { ...cur.ready, menu: true } }));
    setBusy(false);
    toast(`${added} ${added === 1 ? "item" : "items"} added to your menu`, { tone: "ok" });
    router.push("/console/menu", { transitionTypes: ["nav-forward"] });
  };

  const editingSection = draft.sections.find((s) => s.key === editing?.sectionKey);
  return (
    <PhoneScreen
      area="join"
      pad="48px 18px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          {error && <FieldError>{error}</FieldError>}
          <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} style={{ width: "100%" }} onClick={() => void add()} disabled={!count || busy}>
            {count ? `Add ${count} ${count === 1 ? "item" : "items"} to your menu` : "Add items to your menu"}
          </button>
        </div>
      }
    >
      <TitleHead back="/join/ready" title={service ? "Add your services" : "Add your menu"} />
      <p className="muted" style={{ fontSize: "15px", marginTop: "4px" }}>
        {service ? "Make sections like Haircuts or Facials, then add each service with its price" : "Make sections like Breakfast or Meals, then add each item with its price and a photo"}
      </p>

      {draft.sections.map((section) => {
        const problem = sectionProblem(draft, section.key, section.name);
        const showProblem = problem && (submitted || section.name.trim().length > 1);
        return (
          <section key={section.key} className="jm-sec" aria-label={section.name.trim() || "New section"}>
            <div className="jm-sec-head">
              <Inp
                aria-label="Section name"
                value={section.name}
                placeholder={service ? "Haircuts" : "Breakfast"}
                maxLength={40}
                autoFocus={fresh === section.key}
                invalid={!!showProblem}
                aria-describedby={showProblem ? `sec-err-${section.key}` : undefined}
                onChange={(e) => {
                  const name = e.target.value;
                  change((d) => ({ sections: d.sections.map((s) => (s.key === section.key ? { ...s, name } : s)) }));
                }}
                style={{ height: "44px", flex: "1", fontWeight: 600 }}
              />
              {draft.sections.length > 1 && !section.items.length && (
                <button type="button" className="tbtn" onClick={() => change((d) => ({ sections: d.sections.filter((s) => s.key !== section.key) }))}>
                  Remove
                </button>
              )}
            </div>
            {showProblem && (
              <p className="field-error" role="alert" id={`sec-err-${section.key}`}>
                {problem}
              </p>
            )}
            {section.items.length > 0 && (
              <ul className="jm-items">
                {section.items.map((item) => (
                  <li key={item.key} className="arrive">
                    <button type="button" className="jm-item" onClick={() => openItem(section.key, item)} aria-label={`Change ${item.name}, ${inr(item.price)}`}>
                      <span className="jm-thumb">{item.photo ? <Photo value={item.photo} alt="" sizes="44px" ratio="1 / 1" style={{ width: "100%", height: "100%" }} /> : <Icon name="image" size={18} />}</span>
                      <span className="jm-name">
                        {food && item.food && <Mark food={item.food} />}
                        <span>{item.name}</span>
                      </span>
                      <span className="num" style={{ fontSize: "17px" }}>
                        {inr(item.price)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="tbtn" style={{ marginTop: "4px" }} onClick={() => openItem(section.key, null)}>
              <Icon name="plus" size={18} />
              {service ? "Add a service" : "Add an item"}
            </button>
          </section>
        );
      })}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", alignItems: "center", marginTop: "16px" }}>
        <button type="button" className="btn out sm" onClick={addSection}>
          <Icon name="plus" size={18} />
          Add a section
        </button>
        <button type="button" className="tbtn" onClick={() => setPasting(true)}>
          Paste a list instead
        </button>
      </div>
      {!count && (
        <p className="muted" style={{ fontSize: "14px", marginTop: "12px" }} aria-live="polite">
          Nothing yet: tap {service ? "Add a service" : "Add an item"} to start
        </p>
      )}
      <p className="hint" style={{ fontSize: "13px", margin: "12px 0 16px" }}>
        Photos are made small for a quick menu and stay sharp on every screen
      </p>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} label={editing?.item ? "Change the item" : service ? "Add a service" : "Add an item"} dialog>
        {editing && (
          <ItemForm
            key={editing.n}
            item={editing.item}
            sectionName={editingSection?.name.trim() || "this section"}
            service={service}
            food={food}
            shopId={data.shopId}
            taken={(name, except) => inDraft(draft, name, except)}
            onSave={(item, another) => {
              change((d) => putItem(d, editing.sectionKey, item));
              if (!another) setSheetOpen(false);
            }}
            onRemove={
              editing.item
                ? () => {
                    const key = editing.item?.key as string;
                    change((d) => removeItem(d, editing.sectionKey, key));
                    setSheetOpen(false);
                  }
                : undefined
            }
          />
        )}
      </Sheet>

      <Sheet open={pasting} onClose={() => setPasting(false)} label="Paste a list" dialog>
        {pasting && (
          <PasteForm
            text={data.menuText}
            sections={draft.sections.map((s, i) => ({ key: s.key, name: s.name.trim() || `Section ${i + 1}` }))}
            onAdd={(sectionKey, lines) => {
              const result = addPasted(draft, sectionKey, lines, food ? "VEG" : undefined);
              joinStore.set({ menuDraft: result.draft, menuText: "" });
              setPasting(false);
              toast(`${result.added} ${result.added === 1 ? "item" : "items"} added, tap one to change its mark or add a photo`, { tone: "ok" });
            }}
          />
        )}
      </Sheet>
    </PhoneScreen>
  );
}

/** One item: its photo, name, price and (for food) its mark. */
function ItemForm({
  item,
  sectionName,
  service,
  food,
  shopId,
  taken,
  onSave,
  onRemove
}: {
  item: DraftItem | null;
  sectionName: string;
  service: boolean;
  food: boolean;
  shopId: string | null;
  taken: (name: string, except?: string) => boolean;
  onSave: (item: DraftItem, another: boolean) => void;
  onRemove?: () => void;
}) {
  const remote = syncMode() === "remote";
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? rupees(item.price) : "");
  const [foodIndex, setFoodIndex] = useState(Math.max(0, FOODS.indexOf(item?.food ?? "VEG")));
  const [photo, setPhoto] = useState(item?.photo ?? "");
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const upload = usePhotoUpload("item", shopId);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const uploading = upload.state.status === "uploading";

  const paise = paiseOf(price);
  const nameError = nameProblem(name) ?? (taken(name, item?.key) ? `${name.trim()} is already on your menu` : null);
  const priceError = priceProblem(paise);
  const showName = tried || (name.trim().length > 1 && nameError) ? nameError : null;
  const showPrice = tried && priceError;

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Choose a photo (JPG, PNG or WebP)", { tone: "bad" });
    if (file.size > 15 * 1024 * 1024) return toast("That photo is over 15 MB, choose a smaller one", { tone: "bad" });
    if (remote) {
      if (!shopId || !(await asOwner(shopId))) return toast("Your shop is still being set up, try the photo again in a moment", { tone: "bad" });
      const ref = await upload.upload(file);
      if (ref) setPhoto(ref);
      return;
    }
    // On the device (demo): 640 px WebP, small enough to keep and sharp on a phone.
    try {
      setPhoto(await photoDataUrl(file, 640));
    } catch (error) {
      toast(error instanceof UploadError ? error.message : "We couldn't read that photo, try another one", { tone: "bad" });
    }
  };

  const save = (another: boolean) => {
    setTried(true);
    if (nameError) return nameRef.current?.focus();
    if (priceError || paise === null) return priceRef.current?.focus();
    if (uploading) return;
    onSave({ key: item?.key ?? newKey(), name: name.trim(), price: paise, ...(food ? { food: FOODS[foodIndex] } : {}), ...(photo ? { photo } : {}) }, another);
    if (!another) return;
    setSaved(name.trim());
    setName("");
    setPrice("");
    setPhoto("");
    upload.reset();
    setTried(false);
    nameRef.current?.focus();
  };

  const thing = service ? "service" : "item";
  return (
    <form
      className="jm-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      <h2 style={{ fontSize: "20px", fontWeight: 600 }}>{item ? `Change the ${thing}` : `Add ${service ? "a service" : "an item"}`}</h2>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        In {sectionName}
      </p>
      <div style={{ display: "flex", gap: "16px", marginTop: "16px", alignItems: "flex-start" }}>
        <div className="jm-photo">
          <button type="button" className="jm-photo-btn" onClick={() => fileRef.current?.click()} aria-label={photo ? "Change photo" : "Add a photo"}>
            {uploading || upload.state.status === "failed" ? (
              <img src={upload.state.preview ?? ""} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : photo ? (
              <Photo value={photo} alt={`${name.trim() || "Item"} photo`} sizes="96px" ratio="1 / 1" style={{ width: "100%", height: "100%" }} />
            ) : (
              <>
                <Icon name="image" size={24} />
                Add photo
              </>
            )}
            <UploadVeil state={upload.state} onRetry={() => void upload.retry().then((ref) => ref && setPhoto(ref))} />
          </button>
          {photo && !uploading && (
            <button
              type="button"
              className="jm-photo-x"
              aria-label="Remove photo"
              onClick={() => {
                upload.reset();
                setPhoto("");
              }}
            >
              <Icon name="close" size={14} />
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void choosePhoto(e)} />
        </div>
        <div style={{ flex: "1", minWidth: 0, display: "grid", gap: "12px" }}>
          <label className="lbl">
            Name
            <Inp
              ref={nameRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(null);
              }}
              placeholder={service ? "Haircut" : "Masala dosa"}
              autoComplete="off"
              maxLength={80}
              autoFocus={!item}
              invalid={!!showName}
              aria-describedby={showName ? "jm-name-err" : undefined}
              style={{ height: "44px" }}
            />
            {showName && (
              <span className="field-error" role="alert" id="jm-name-err">
                {showName}
              </span>
            )}
          </label>
          <label className="lbl">
            Price
            <Inp
              ref={priceRef}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              pre={<span className="muted">₹</span>}
              placeholder="80"
              inputMode="decimal"
              autoComplete="off"
              invalid={!!showPrice}
              aria-describedby={showPrice ? "jm-price-err" : undefined}
              style={{ height: "44px" }}
            />
            {showPrice && (
              <span className="field-error" role="alert" id="jm-price-err">
                {priceError}
              </span>
            )}
          </label>
        </div>
      </div>
      {food && (
        <Seg
          index={foodIndex}
          onChange={setFoodIndex}
          label="Food type"
          style={{ display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "16px", fontSize: "15px" }}
          onStyle={{ flex: "1", display: "flex", gap: "8px", alignItems: "center", justifyContent: "center", padding: "8px 12px", borderRadius: "7px", fontWeight: "600", background: "#fff", color: "#000", boxShadow: "0 1px 2px rgba(0,0,0,.08)" }}
          offStyle={{ flex: "1", display: "flex", gap: "8px", alignItems: "center", justifyContent: "center", padding: "8px 12px", borderRadius: "7px", fontWeight: "500", background: "transparent", color: "#3d443b" }}
          items={FOODS.map((f) => (
            <Fragment key={f}>
              <span className={markClass(f)} aria-hidden />
              {FOOD_LABEL[f]}
            </Fragment>
          ))}
        />
      )}
      <p className="muted" style={{ fontSize: "13px", marginTop: "12px", minHeight: "18px" }} aria-live="polite">
        {saved ? `${saved} added, add the next one` : "A square photo in good light looks best"}
      </p>
      <div className="jm-actions">
        <button type="submit" className={`btn ink${uploading ? " busy" : ""}`} disabled={uploading}>
          {item ? "Save" : `Add ${thing}`}
        </button>
        {!item && (
          <button type="button" className="btn out" disabled={uploading} onClick={() => save(true)}>
            Add and start another
          </button>
        )}
        {onRemove && (
          <button type="button" className="tbtn" style={{ color: "#c21f1f", justifySelf: "start" }} onClick={onRemove}>
            Remove {thing}
          </button>
        )}
      </div>
    </form>
  );
}

/** A long menu typed or pasted at once: one item per line, the price last. */
function PasteForm({ text, sections, onAdd }: { text: string; sections: { key: string; name: string }[]; onAdd: (sectionKey: string, lines: { name: string; price: number }[]) => void }) {
  const [into, setInto] = useState(sections[sections.length - 1].key);
  const lines = parseMenu(text);
  const good = lines.filter((l) => l.price !== null && l.price >= 100 && !l.dup) as { name: string; price: number }[];
  return (
    <div className="jm-form">
      <h2 style={{ fontSize: "20px", fontWeight: 600 }}>Paste a list</h2>
      <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
        One item per line with its price at the end, like Masala dosa 80
      </p>
      {sections.length > 1 && (
        <label className="lbl" style={{ marginTop: "16px" }}>
          Add them to
          <span className="inp select-box" style={{ height: "44px" }}>
            <select value={into} onChange={(e) => setInto(e.target.value)}>
              {sections.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </select>
            <Icon name="back" size={16} style={{ transform: "rotate(-90deg)", pointerEvents: "none" }} />
          </span>
        </label>
      )}
      <label className="lbl" style={{ marginTop: "16px" }}>
        Your list
        <Inp multiline rows={6} value={text} onChange={(e) => joinStore.set({ menuText: e.target.value })} placeholder={"Idli 2 pcs 40\nMasala dosa 80\nFilter coffee 25"} spellCheck={false} style={{ height: "148px" }} />
      </label>
      {lines.length > 0 && (
        <ul className="jm-items" aria-live="polite" style={{ maxHeight: "200px", overflow: "auto" }}>
          {lines.map((l, i) => (
            <li key={`${l.line}-${i}`} className="jm-line">
              <span style={{ flex: "1", minWidth: 0 }}>{l.name || l.line}</span>
              {l.dup ? (
                <span className="chip wait">Twice, added once</span>
              ) : l.price === null || l.price < 100 ? (
                <span className="chip bad">No price</span>
              ) : (
                <span className="num" style={{ fontSize: "16px" }}>
                  {inr(l.price)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="jm-actions">
        <button type="button" className="btn ink" disabled={!good.length} onClick={() => onAdd(into, good)}>
          {good.length ? `Add ${good.length} ${good.length === 1 ? "item" : "items"}` : "Add items"}
        </button>
      </div>
    </div>
  );
}

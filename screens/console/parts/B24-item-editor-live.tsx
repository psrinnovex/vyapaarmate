"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Fragment, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Act, Icon, Inp, Photo, Seg, toast, UploadVeil, usePhotoUpload } from "@/ui/vm";
import { syncMode } from "@/features/sync/runtime";
import { useClient } from "@/features/sync/react";
import { inr } from "@/features/sync/format";
import { isFood, type FoodType, type Item } from "@/features/sync/model";
import { readLocal, setLocal, useLocal, type ItemExtra } from "./shop-ops-store";
import { OwnerSync, SHOP_ID, itemBySlug, rupeesText, toPaise, useShopData, type ShopData } from "./shop-ops";

export function ItemEditorLive() {
  return (
    <OwnerSync>
      <ItemEditorPage />
    </OwnerSync>
  );
}

const FOODS: FoodType[] = ["VEG", "EGG", "NON_VEG"];
const GST_RATES = [0, 5, 12, 18, 28];

/** Starting values the design shows for the demo shop's signature item. */
const DESIGN_DEFAULTS: Record<string, ItemExtra> = {
  "Masala dosa": { local: "మసాలా దోసె", options: [{ name: "Extra chutney", price: 1000 }, { name: "Make it ghee roast", price: 2000 }] }
};

function Header({ title, onSave }: { title: string; onSave?: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
      <Link
        aria-label="Back"
        style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
        href="/console/menu"
        transitionTypes={["nav-back"]}
      >
        <Icon name="back" size={22} />
      </Link>
      <p className="d" style={{ fontSize: "26px", flex: "1", minWidth: 0, overflowWrap: "anywhere" }}>
        {title}
      </p>
      {onSave && (
        <button type="button" className="ops-act" data-submit="" onClick={onSave} title="Save (Enter on the last field)" style={{ minHeight: 44, padding: "0 4px" }}>
          Save
        </button>
      )}
    </div>
  );
}

function ItemEditorPage() {
  const params = useParams<{ item: string }>();
  const key = decodeURIComponent(params.item ?? "");
  const data = useShopData();
  const local = useLocal();
  if (!data.ready) {
    return (
      <div className="ops">
        <Header title="Item" />
        <p className="muted" role="status" style={{ marginTop: 12 }}>
          Getting the item…
        </p>
      </div>
    );
  }
  const isNew = key === "new";
  const item = isNew ? null : itemBySlug(data.items, key);
  if (!isNew && !item) {
    return (
      <div className="ops">
        <Header title="Item not found" />
        <p style={{ marginTop: 12 }}>This item is not on your menu any more</p>
        <Link className="btn out sm" style={{ marginTop: 14 }} href="/console/menu" transitionTypes={["nav-back"]}>
          Back to menu
        </Link>
      </div>
    );
  }
  const extra = { ...(item ? DESIGN_DEFAULTS[data.world.items[item.id]?.name ?? ""] : null), ...(item ? local.items[item.id] : null) };
  return <Editor key={item?.id ?? "new"} item={item} extra={extra} data={data} />;
}

type Field = "name" | "local" | "price" | "stock" | "gst" | "hsn";

function Editor({ item, extra, data }: { item: Item | null; extra: ItemExtra; data: ShopData }) {
  const client = useClient();
  const router = useRouter();
  const food = isFood(data.shop.kind);
  const syncedSections = data.sections.filter((s) => !s.local);
  const [name, setName] = useState(item?.name ?? "");
  const [localName, setLocalName] = useState(extra.local ?? "");
  const [foodIndex, setFoodIndex] = useState(Math.max(0, FOODS.indexOf(extra.food ?? item?.food ?? "VEG")));
  // Every section the item shows in; the first is its own (categoryId), the rest `alsoIn`.
  const [chosen, setChosen] = useState<string[]>(() => (item ? [item.categoryId, ...(item.alsoIn ?? [])] : syncedSections[0] ? [syncedSections[0].id] : []));
  const toggleSection = (id: string) => setChosen((c) => (c.includes(id) ? (c.length > 1 ? c.filter((x) => x !== id) : c) : [...c, id]));
  const [price, setPrice] = useState(item ? rupeesText(item.price) : "");
  const [stock, setStock] = useState(item?.stock === null || !item ? "" : String(item.stock));
  const [gst, setGst] = useState(`${extra.gstPercent ?? data.shop.gstBps / 100}%`);
  const [hsn, setHsn] = useState(extra.hsn ?? (food ? "996331" : ""));
  const [options, setOptions] = useState(extra.options ?? []);
  // Real data: the photo is an uploaded reference on the item itself; the demo keeps a picture on this device.
  const remote = syncMode() === "remote";
  const [photo, setPhoto] = useState((remote ? item?.photo : extra.photo) ?? "");
  const photoUpload = usePhotoUpload("item", SHOP_ID);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [adding, setAdding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const errors: Partial<Record<Field, string>> = {};
  const cleanName = name.trim();
  if (cleanName.length < 2) errors.name = "Give the item a name customers will recognise.";
  else if (cleanName.length > 60) errors.name = "Keep the name under 60 letters.";
  else if (data.items.some((i) => i.id !== item?.id && i.name.toLowerCase() === cleanName.toLowerCase())) errors.name = `${cleanName} is already on your menu.`;
  if (localName.trim().length > 60) errors.local = "Keep the name under 60 letters.";
  const paise = toPaise(price);
  if (!price.trim()) errors.price = "Enter a price in rupees, like 80 or 131.25.";
  else if (paise === null) errors.price = "Use numbers only, with up to 2 digits after the point.";
  else if (paise < 100 || paise > 10_000_000) errors.price = "Enter a price between ₹1 and ₹1,00,000.";
  const stockNum = stock.trim() === "" ? null : Number(stock.trim());
  if (stockNum !== null && (!Number.isInteger(stockNum) || stockNum < 0 || stockNum > 9999)) errors.stock = "Use a whole number up to 9,999, or leave empty.";
  const gstNum = Number(gst.replace(/[%\s]/g, ""));
  if (!GST_RATES.includes(gstNum) || gst.replace(/[%\s]/g, "") === "") errors.gst = "GST is 0, 5, 12, 18 or 28%.";
  if (hsn.trim() && !/^\d{4,8}$/.test(hsn.trim())) errors.hsn = "HSN or SAC has 4 to 8 digits.";
  const show = (f: Field) => (submitted || touched[f] ? errors[f] : undefined);
  const blur = (f: Field) => () => setTouched((t) => ({ ...t, [f]: true }));
  const err = (f: Field) =>
    show(f) ? (
      <p className="field-error" role="alert" id={`err-${f}`}>
        {show(f)}
      </p>
    ) : null;
  const aria = (f: Field) => ({ id: `field-${f}`, invalid: !!show(f), "aria-describedby": show(f) ? `err-${f}` : undefined, onBlur: blur(f) });

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Choose a photo (JPG, PNG or WebP)", { tone: "bad" });
    if (file.size > 15 * 1024 * 1024) return toast("That photo is over 15 MB. Choose a smaller one.", { tone: "bad" });
    if (remote) {
      const ref = await photoUpload.upload(file);
      if (ref) setPhoto(ref);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setPhoto(canvas.toDataURL("image/jpeg", 0.82));
    } catch {
      toast("We couldn't read that photo. Try another one.", { tone: "bad" });
    }
  };

  const save = () => {
    setSubmitted(true);
    const order: Field[] = ["name", "local", "price", "stock", "gst", "hsn"];
    const first = order.find((f) => errors[f]);
    if (first) {
      document.getElementById(`field-${first}`)?.focus();
      return;
    }
    if (photoUpload.state.status === "uploading") return toast("Wait a moment: the photo is still uploading", { tone: "info" });
    const nextExtra: ItemExtra = { local: localName.trim(), food: food ? FOODS[foodIndex] : undefined, gstPercent: gstNum, hsn: hsn.trim(), options, photo: remote ? undefined : photo || undefined };
    const sections = chosen.filter((id) => syncedSections.some((s) => s.id === id));
    if (!item) {
      const categoryId = sections[0];
      if (!categoryId) return toast("Add a section first, from Sections", { tone: "bad" });
      const added = client.mutate("item.add", { shopId: SHOP_ID, categoryId, name: cleanName, price: paise as number, food: food ? FOODS[foodIndex] : undefined, ...(sections.length > 1 ? { alsoIn: sections.slice(1) } : {}), ...(remote && photo ? { photo } : {}) });
      if (!added.ok) return toast(added.error, { tone: "bad" });
      const id = `i_${added.id}`;
      if (stockNum !== null) client.mutate("item.stock", { itemId: id, stock: stockNum });
      setLocal((s) => ({ items: { ...s.items, [id]: nextExtra } }));
      toast(`${cleanName} added at ${inr(paise as number)}. Customers see it now.`, { tone: "ok" });
      router.push("/console/menu", { transitionTypes: ["nav-back"] });
      return;
    }
    const before = { price: data.world.items[item.id].price, stock: data.world.items[item.id].stock, extra: readLocal().items[item.id] };
    const synced = data.world.items[item.id];
    if (paise !== synced.price && !client.mutate("item.price", { itemId: item.id, price: paise as number }).ok) return toast("The price was not saved. Try again.", { tone: "bad" });
    if (stockNum !== synced.stock) client.mutate("item.stock", { itemId: item.id, stock: stockNum });
    // Sections are the shop's, in the demo too: customers see the item under each of them.
    if (sections.length && [synced.categoryId, ...(synced.alsoIn ?? [])].join() !== sections.join()) {
      const moved = client.mutate("item.update", { itemId: item.id, patch: { categoryId: sections[0], alsoIn: sections.slice(1) } });
      if (!moved.ok) return toast(moved.error, { tone: "bad" });
    }
    if (remote) {
      // Name, mark and photo live on the item for everyone (the demo keeps them on this device).
      const patch: Record<string, unknown> = {};
      if (cleanName !== synced.name) patch.name = cleanName;
      if (food && FOODS[foodIndex] !== synced.food) patch.food = FOODS[foodIndex];
      if ((photo || null) !== (synced.photo ?? null)) patch.photo = photo || null;
      if (Object.keys(patch).length && !client.mutate("item.update", { itemId: item.id, patch }).ok) return toast("The changes were not saved. Try again.", { tone: "bad" });
    }
    setLocal((s) => ({ items: { ...s.items, [item.id]: { ...nextExtra, name: cleanName !== synced.name ? cleanName : undefined } } }));
    toast(`${cleanName} saved`, {
      tone: "ok",
      action: {
        label: "Undo",
        onClick: () => {
          if (paise !== before.price) client.mutate("item.price", { itemId: item.id, price: before.price });
          if (stockNum !== before.stock) client.mutate("item.stock", { itemId: item.id, stock: before.stock });
          setLocal((s) => {
            const items = { ...s.items };
            if (before.extra) items[item.id] = before.extra;
            else delete items[item.id];
            return { items };
          });
          toast(`${synced.name} is back as it was`, { tone: "info" });
        }
      }
    });
    router.push("/console/menu", { transitionTypes: ["nav-back"] });
  };

  return (
    <div className="ops" data-form="">
      <Header title={cleanName || (item ? item.name : "New item")} onSave={save} />
      <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button
            type="button"
            className="panel"
            onClick={() => fileRef.current?.click()}
            aria-label={photo ? "Change photo" : "Add a photo"}
            style={{ width: "92px", height: "92px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "4px", fontSize: "12px", fontWeight: "600", border: 0, overflow: "hidden", padding: 0, cursor: "pointer" }}
          >
            {photoUpload.state.status === "uploading" || photoUpload.state.status === "failed" ? (
              <img src={photoUpload.state.preview ?? ""} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : photo ? (
              <Photo value={photo} alt={`${cleanName || "Item"} photo`} sizes="92px" ratio="1 / 1" style={{ width: "100%", height: "100%" }} />
            ) : (
              <>
                <Icon name="image" size={24} />
                Photo
              </>
            )}
            <UploadVeil state={photoUpload.state} onRetry={() => void photoUpload.retry().then((ref) => ref && setPhoto(ref))} />
          </button>
          {photo && (
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => {
                photoUpload.reset();
                setPhoto("");
              }}
              style={{ position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, background: "rgba(0,0,0,.7)", color: "#fff", border: 0, display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={14} />
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={choosePhoto} />
        </div>
        <div style={{ flex: "1", minWidth: 0 }}>
          <label className="lbl" style={{ marginTop: "0px" }}>
            Name
            <Inp value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" style={{ height: "40px", gap: "8px" }} {...aria("name")} />
            {err("name")}
          </label>
          <label className="lbl" style={{ marginTop: "8px" }}>
            Name in Telugu
            <Inp value={localName} onChange={(e) => setLocalName(e.target.value)} autoComplete="off" lang="te" style={{ height: "40px", gap: "8px" }} {...aria("local")} />
            {err("local")}
          </label>
        </div>
      </div>
      {syncedSections.length > 1 && (
        <div style={{ marginTop: "14px" }}>
          <p style={{ fontWeight: 600, fontSize: "15px" }} id="item-sections">
            Sections
          </p>
          <div role="group" aria-labelledby="item-sections" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
            {syncedSections.map((s) => {
              const on = chosen.includes(s.id);
              return (
                <button key={s.id} type="button" aria-pressed={on} className={`chip${on ? " ink" : ""}`} onClick={() => toggleSection(s.id)} style={{ minHeight: "36px", padding: "0 12px", fontSize: "14px" }}>
                  {s.name}
                  {on && chosen[0] === s.id && chosen.length > 1 ? ", main" : ""}
                </button>
              );
            })}
          </div>
          <span className="hint" style={{ display: "block", marginTop: "6px", fontSize: "13px" }}>
            Pick every section it shows in, like a combo under Breakfast and Combos
          </span>
        </div>
      )}
      {food && (
        <Seg
          index={foodIndex}
          onChange={setFoodIndex}
          label="Food type"
          style={{ display: "flex", padding: "4px", background: "#f2f4f0", borderRadius: "10px", marginTop: "14px", fontSize: "15px" }}
          onStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", background: "#fff" }}
          offStyle={{ flex: "1", textAlign: "center", padding: "8px 12px", borderRadius: "7px", textDecoration: "none", fontWeight: "600", color: "#5b6259" }}
          items={[
            <Fragment key={0}>
              <span className="veg" style={{ verticalAlign: "-3px" }}></span> Veg
            </Fragment>,
            <Fragment key={1}>Egg</Fragment>,
            <Fragment key={2}>
              <span className="nonveg" style={{ verticalAlign: "-3px" }}></span> Non-veg
            </Fragment>
          ]}
        />
      )}
      <div className="ops-two">
        <label className="lbl" style={{ marginTop: "12px" }}>
          Price
          <Inp value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" style={{ height: "44px", gap: "8px" }} pre={<>₹</>} {...aria("price")} />
          {err("price")}
        </label>
        <label className="lbl" style={{ marginTop: "12px" }}>
          Stock today
          <Inp value={stock} onChange={(e) => setStock(e.target.value)} inputMode="numeric" placeholder="Not counted" style={{ height: "44px", gap: "8px" }} {...aria("stock")} />
          {err("stock") ?? <span className="hint">Sold out at 0</span>}
        </label>
      </div>
      <div className="ops-two">
        <label className="lbl" style={{ marginTop: "6px" }}>
          GST rate
          <Inp value={gst} onChange={(e) => setGst(e.target.value)} inputMode="decimal" style={{ height: "44px", gap: "8px" }} {...aria("gst")} />
          {err("gst")}
        </label>
        <label className="lbl" style={{ marginTop: "6px" }}>
          HSN or SAC
          <Inp value={hsn} onChange={(e) => setHsn(e.target.value)} inputMode="numeric" style={{ height: "44px", gap: "8px" }} {...aria("hsn")} />
          {err("hsn")}
        </label>
      </div>
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Options</p>
      <div style={{ marginTop: "6px" }}>
        {options.map((o, i) => (
          <OptionRow key={`${o.name}-${i}`} last={i === options.length - 1 && !adding} name={o.name} price={o.price} onRemove={() => setOptions(options.filter((_, n) => n !== i))}>
            {i === options.length - 1 && !adding && <AddOption onClick={() => setAdding(true)} />}
          </OptionRow>
        ))}
        {!options.length && !adding && (
          <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
            <span className="muted" style={{ flex: "1", fontSize: "15px" }}>
              No options yet, like extra chutney.
            </span>
            <AddOption onClick={() => setAdding(true)} />
          </div>
        )}
        {adding && (
          <NewOption
            onAdd={(o) => {
              setOptions([...options, o]);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
            taken={options.map((o) => o.name.toLowerCase())}
          />
        )}
      </div>
      <div style={{ height: 24 }} />
    </div>
  );

}

function AddOption({ onClick }: { onClick: () => void }) {
  return (
    <Act style={{ fontWeight: "600" }} onClick={onClick}>
      Add option
    </Act>
  );
}

function OptionRow({ name, price, last, onRemove, children }: { name: string; price: number; last: boolean; onRemove: () => void; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", borderBottom: last ? 0 : "1px solid #dfe3dc" }}>
      <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35", minWidth: 0 }}>
        {name}
        <br />
        <span className="muted" style={{ fontSize: "14px" }}>
          {inr(price)}
        </span>
      </span>
      <button type="button" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", border: 0, background: "transparent", color: "#5b6259" }}>
        <Icon name="close" size={18} />
      </button>
      {children}
    </div>
  );
}

function NewOption({ onAdd, onCancel, taken }: { onAdd: (o: { name: string; price: number }) => void; onCancel: () => void; taken: string[] }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [tried, setTried] = useState(false);
  const paise = toPaise(price);
  const nameErr = name.trim().length < 2 ? "Name the option." : taken.includes(name.trim().toLowerCase()) ? "That option is already there." : "";
  const priceErr = price.trim() === "" ? "" : paise === null || paise > 10_000_000 ? "Enter the extra price in rupees, or leave empty." : "";
  const add = () => {
    setTried(true);
    if (nameErr || priceErr) return;
    onAdd({ name: name.trim(), price: paise ?? 0 });
  };
  return (
    <div data-form="" className="card" style={{ padding: 12, marginTop: 8 }} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <div className="ops-two">
        <label className="lbl">
          Option
          <Inp autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Like Extra chutney" style={{ height: 44 }} invalid={tried && !!nameErr} />
        </label>
        <label className="lbl">
          Extra price
          <Inp value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0" pre={<>₹</>} style={{ height: 44, gap: 8 }} invalid={tried && !!priceErr} />
        </label>
      </div>
      {tried && (nameErr || priceErr) && (
        <p className="field-error" role="alert" style={{ marginTop: 6 }}>
          {nameErr || priceErr}
        </p>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" className="btn ink sm" data-submit="" onClick={add}>
          Add
        </button>
        <button type="button" className="btn ghost sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

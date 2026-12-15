"use client";

import Link from "@/ui/link";
import { Reorder, useDragControls } from "framer-motion";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon, Inp, PhoneScreen, toast } from "@/ui/vm";
import { plural } from "@/features/sync/format";
import { useClient } from "@/features/sync/react";
import { inSection } from "@/features/sync/model";
import { BUSINESS } from "@/features/sync/business";
import { categoryExample, categoryIdeas, categoryProblem } from "@/features/menu-categories";
import { setLocal } from "./shop-ops-store";
import { OwnerSync, focusRow, useShopData } from "./shop-ops";

export function SectionsLive() {
  return (
    <OwnerSync>
      <Sections />
    </OwnerSync>
  );
}

function Sections() {
  const data = useShopData();
  const client = useClient();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  // the order while dragging; it is saved on the shop when the drag ends
  const [dragged, setDragged] = useState<string[] | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const ids = dragged ?? data.sections.map((s) => s.id);
  const shown = dragged ? dragged.map((id) => data.sections.find((s) => s.id === id)).filter((s) => !!s) : data.sections;

  /** Sections on the shop, in this order: every device and customer sees it. */
  const saveOrder = (next: string[]) => {
    const synced = next.filter((id) => !data.sections.find((s) => s.id === id)?.local);
    const r = client.mutate("category.order", { shopId: BUSINESS, ids: synced });
    if (!r.ok && r.error !== "Nothing changed.") toast(r.error, { tone: "bad" });
    return r.ok;
  };

  /** A section made on this device before sections were saved on the shop. */
  const promote = (id: string, sectionName: string) => {
    const r = client.mutate("category.add", { shopId: BUSINESS, name: sectionName });
    if (!r.ok) return toast(r.error, { tone: "bad" });
    setLocal((s) => ({ newSections: s.newSections.filter((n) => n.id !== id) }));
    toast(`${sectionName} is on your menu now`, { tone: "ok" });
  };

  // Common categories for this kind of shop (a kirana's Staples, a salon's Hair), one tap to add
  const names = data.sections.map((s) => s.name);
  const ideas = data.ready ? categoryIdeas(data.shop.kind, names) : [];
  const example = data.ready ? categoryExample(data.shop.kind, names) : "";

  const add = (typed = name, fromField = true) => {
    const clean = typed.trim();
    const problem = categoryProblem(clean, names, example);
    if (fromField) setError(problem);
    if (problem) {
      if (fromField) field.current?.focus();
      else toast(problem, { tone: "bad" });
      return;
    }
    const r = client.mutate("category.add", { shopId: BUSINESS, name: clean });
    if (!r.ok) {
      if (fromField) setError(r.error);
      else toast(r.error, { tone: "bad" });
      return;
    }
    const id = `k_${r.id}`;
    if (fromField) setName("");
    setSaid(`${clean} added at the end.`);
    toast(`${clean} added`, { tone: "ok", action: { label: "Undo", onClick: () => client.mutate("category.remove", { categoryId: id }) } });
  };

  /** Only an empty category goes (the shop says what to move first); Undo puts it back in its place. */
  const remove = (id: string, sectionName: string, local: boolean) => {
    if (local) {
      setLocal((s) => ({ newSections: s.newSections.filter((n) => n.id !== id) }));
      setSaid(`${sectionName} removed.`);
      return toast(`${sectionName} removed`, { tone: "ok" });
    }
    const order = data.sections.filter((s) => !s.local).map((s) => s.id);
    const r = client.mutate("category.remove", { categoryId: id });
    if (!r.ok) return toast(r.error, { tone: "bad" });
    setSaid(`${sectionName} removed.`);
    toast(`${sectionName} removed`, {
      tone: "ok",
      action: {
        label: "Undo",
        onClick: () => {
          const back = client.mutate("category.add", { shopId: BUSINESS, name: sectionName });
          if (back.ok) client.mutate("category.order", { shopId: BUSINESS, ids: order.map((x) => (x === id ? `k_${back.id}` : x)) });
        }
      }
    });
  };

  const move = (id: string, by: number) => {
    const at = ids.indexOf(id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(at, 1);
    next.splice(to, 0, id);
    if (!saveOrder(next)) return;
    const section = data.sections[at];
    setSaid(`${section.name} moved to ${to + 1} of ${ids.length}.`);
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-row]");
    if (!row || event.target !== row) return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-row]"));
    const at = rows.indexOf(row);
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      move(row.dataset.id as string, event.key === "ArrowUp" ? -1 : 1);
      requestAnimationFrame(() => row.focus());
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusRow(rows, Math.max(0, Math.min(rows.length - 1, at + (event.key === "ArrowDown" ? 1 : -1))));
    } else if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      row.querySelector<HTMLButtonElement>("[data-edit]")?.click();
    } else if (event.key === "Delete") {
      event.preventDefault();
      row.querySelector<HTMLButtonElement>("[data-remove]")?.click();
    }
  };

  return (
    <PhoneScreen
      area="console"
      pad="48px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button className="btn ink lg" style={{ width: "100%" }} type="button" onClick={() => add()}>
            <Icon name="plus" size={18} />
            Add category
          </button>
        </div>
      }
    >
      <div className="ops">
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Link
            aria-label="Back"
            style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
            href="/console/menu"
            transitionTypes={["nav-back"]}
          >
            <Icon name="back" size={22} />
          </Link>
          <p className="d" style={{ fontSize: "26px", flex: "1" }}>
            Categories
          </p>
        </div>
        <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
          Every item goes in a category, drag to change the order customers see.
          <span className="sr-only"> With the keyboard, Alt and the up or down arrow moves the chosen category, and Delete removes an empty one.</span>
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {said}
        </p>
        {!data.ready ? (
          <p className="muted" role="status" style={{ marginTop: 12 }}>
            Getting your categories…
          </p>
        ) : (
          <div onKeyDown={onKey}>
            <Reorder.Group
              as="div"
              axis="y"
              values={ids}
              onReorder={setDragged}
              style={{ listStyle: "none", padding: 0, margin: 0 }}
            >
              {shown.map((s, i) => (
                <Row
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  local={s.local}
                  count={data.items.filter((it) => inSection(it, s.id)).length}
                  first={i === 0}
                  index={i}
                  total={ids.length}
                  onPromote={() => promote(s.id, s.name)}
                  onRemove={() => remove(s.id, s.name, s.local)}
                  onRename={(next) => {
                    if (s.local) {
                      setLocal((l) => ({ sectionNames: { ...l.sectionNames, [s.id]: next } }));
                      return true;
                    }
                    const r = client.mutate("category.update", { categoryId: s.id, name: next });
                    if (!r.ok && r.error !== "Nothing changed.") toast(r.error, { tone: "bad" });
                    return r.ok;
                  }}
                  onMoved={() => {
                    const from = data.sections.map((x) => x.id);
                    const to = dragged ?? from;
                    setDragged(null);
                    if (to.join() === from.join() || !saveOrder(to)) return;
                    toast(`${s.name} moved`, { tone: "ok", action: { label: "Undo", onClick: () => saveOrder(from) } });
                    setSaid(`${s.name} moved to ${to.indexOf(s.id) + 1} of ${ids.length}.`);
                  }}
                />
              ))}
            </Reorder.Group>
          </div>
        )}
        <label className="lbl" style={{ marginTop: "18px" }}>
          New category
          <Inp
            ref={field}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
            placeholder={example ? `Like ${example}` : ""}
            maxLength={40}
            type="text"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            invalid={!!error}
            aria-describedby={error ? "section-error" : undefined}
            style={{ height: "48px", gap: "8px" }}
          />
          {error && (
            <p className="field-error" role="alert" id="section-error">
              {error}
            </p>
          )}
        </label>
        {ideas.length > 0 && (
          <div style={{ marginTop: "16px" }}>
            <p style={{ fontWeight: 600, fontSize: "15px" }} id="category-ideas">
              Common for shops like yours
            </p>
            <div role="group" aria-labelledby="category-ideas" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
              {ideas.map((idea) => (
                <button key={idea} type="button" className="chip" aria-label={`Add ${idea}`} onClick={() => add(idea, false)}>
                  <Icon name="plus" size={14} />
                  {idea}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </PhoneScreen>
  );
}

function Row({ id, name, local, count, first, index, total, onMoved, onRename, onPromote, onRemove }: { id: string; name: string; local: boolean; count: number; first: boolean; index: number; total: number; onMoved: () => void; onRename: (name: string) => boolean; onPromote: () => void; onRemove: () => void }) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const rowRef = useRef<HTMLDivElement>(null);

  const rename = () => {
    const clean = text.trim();
    if (clean.length < 2) {
      toast("A category needs a name of 2 letters or more", { tone: "bad" });
      return;
    }
    setEditing(false);
    if (clean !== name && onRename(clean)) toast(`Renamed to ${clean}`, { tone: "ok", action: { label: "Undo", onClick: () => onRename(name) } });
    requestAnimationFrame(() => rowRef.current?.focus());
  };

  return (
    <Reorder.Item
      as="div"
      value={id}
      ref={rowRef}
      dragListener={false}
      dragControls={controls}
      layout
      data-row=""
      data-id={id}
      tabIndex={first ? 0 : -1}
      aria-label={`${name}, ${plural(count, "item")}, position ${index + 1} of ${total}`}
      aria-roledescription="Movable category"
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        onMoved();
      }}
      className={dragging ? "slip" : "card"}
      style={{
        padding: "12px 14px",
        marginTop: "8px",
        display: "flex",
        gap: "12px",
        alignItems: "center",
        position: "relative",
        background: "#fff",
        boxShadow: dragging ? "0 18px 30px -18px rgba(0,0,0,.4)" : "none",
        rotate: dragging ? -1 : 0,
        zIndex: dragging ? 2 : 0
      }}
    >
      <span className={`ops-drag${dragging ? "" : " muted"}`} aria-hidden onPointerDown={(e) => controls.start(e)} style={{ display: "flex", padding: 4, margin: -4 }} title="Drag to reorder">
        <Icon name="menu" size={20} />
      </span>
      {editing ? (
        <span data-enter="native" style={{ flex: 1, minWidth: 0 }}>
          <Inp
            autoFocus
            value={text}
            aria-label={`New name for ${name}`}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                rename();
              } else if (e.key === "Escape") {
                setText(name);
                setEditing(false);
                requestAnimationFrame(() => rowRef.current?.focus());
              }
            }}
            onBlur={rename}
            style={{ height: 36 }}
          />
        </span>
      ) : (
        <b style={{ flex: "1", minWidth: 0 }}>{name}</b>
      )}
      {local ? (
        <button type="button" className="btn out sm" onClick={onPromote} title="Only on this device so far">
          Add to menu
        </button>
      ) : (
        <span className="muted" style={{ fontSize: "14px" }}>
          {plural(count, "item")}
        </span>
      )}
      {!dragging && (
        <button type="button" data-edit="" tabIndex={-1} aria-label={`Rename ${name}`} title="Rename (Enter)" onClick={() => { setText(name); setEditing(true); }} style={{ border: 0, background: "transparent", padding: 4, margin: -4, display: "flex", color: "inherit" }}>
          <Icon name="edit" size={18} />
        </button>
      )}
      {!dragging && !editing && (
        <button type="button" data-remove="" tabIndex={-1} aria-label={`Remove ${name}`} title="Remove (Delete)" onClick={onRemove} style={{ border: 0, background: "transparent", padding: 4, margin: -4, display: "flex", color: "inherit" }}>
          <Icon name="trash" size={18} />
        </button>
      )}
    </Reorder.Item>
  );
}

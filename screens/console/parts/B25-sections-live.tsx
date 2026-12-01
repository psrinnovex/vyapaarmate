"use client";

import Link from "next/link";
import { Reorder, useDragControls } from "framer-motion";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon, Inp, PhoneScreen, toast } from "@/ui/vm";
import { plural } from "@/features/sync/format";
import { readLocal, setLocal } from "./shop-ops-store";
import { OwnerSync, focusRow, useShopData } from "./shop-ops";

export function SectionsLive() {
  return (
    <OwnerSync>
      <Sections />
    </OwnerSync>
  );
}

function saveOrder(ids: string[]) {
  setLocal(() => ({ sectionOrder: ids }));
}

function Sections() {
  const data = useShopData();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const ids = data.sections.map((s) => s.id);

  const add = () => {
    const clean = name.trim();
    const problem =
      clean.length < 2 ? "Name the section, like Evening specials." : clean.length > 40 ? "Keep it under 40 letters." : data.sections.some((s) => s.name.toLowerCase() === clean.toLowerCase()) ? `${clean} is already a section.` : "";
    setError(problem);
    if (problem) {
      field.current?.focus();
      return;
    }
    const id = `k_local_${Date.now().toString(36)}`;
    setLocal((s) => ({ newSections: [...s.newSections, { id, name: clean }], sectionOrder: [...ids, id] }));
    setName("");
    setSaid(`${clean} added at the end.`);
    toast(`${clean} added`, { tone: "ok", action: { label: "Undo", onClick: () => setLocal((s) => ({ newSections: s.newSections.filter((n) => n.id !== id), sectionOrder: s.sectionOrder.filter((n) => n !== id) })) } });
  };

  const move = (id: string, by: number) => {
    const at = ids.indexOf(id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(at, 1);
    next.splice(to, 0, id);
    saveOrder(next);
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
    }
  };

  return (
    <PhoneScreen
      area="console"
      pad="48px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button className="btn ink lg" style={{ width: "100%" }} type="button" onClick={add}>
            <Icon name="plus" size={18} />
            Add section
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
            Sections
          </p>
        </div>
        <p className="muted" style={{ fontSize: "14px", marginTop: "2px" }}>
          Drag to change the order customers see.
          <span className="sr-only"> With the keyboard, Alt and the up or down arrow moves the chosen section.</span>
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {said}
        </p>
        {!data.ready ? (
          <p className="muted" role="status" style={{ marginTop: 12 }}>
            Getting your sections…
          </p>
        ) : (
          <div onKeyDown={onKey}>
            <Reorder.Group
              as="div"
              axis="y"
              values={ids}
              onReorder={saveOrder}
              style={{ listStyle: "none", padding: 0, margin: 0 }}
            >
              {data.sections.map((s, i) => (
                <Row key={s.id} id={s.id} name={s.name} count={data.items.filter((it) => it.categoryId === s.id).length} first={i === 0} index={i} total={ids.length} onMoved={(from) => {
                  const now = readLocal().sectionOrder;
                  toast(`${s.name} moved`, { tone: "ok", action: { label: "Undo", onClick: () => saveOrder(from) } });
                  setSaid(`${s.name} moved to ${now.indexOf(s.id) + 1} of ${ids.length}.`);
                }} />
              ))}
            </Reorder.Group>
          </div>
        )}
        <label className="lbl" style={{ marginTop: "18px" }}>
          New section
          <Inp
            ref={field}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
            placeholder="Like Evening specials"
            type="text"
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
      </div>
    </PhoneScreen>
  );
}

function Row({ id, name, count, first, index, total, onMoved }: { id: string; name: string; count: number; first: boolean; index: number; total: number; onMoved: (from: string[]) => void }) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const from = useRef<string[]>([]);
  const rowRef = useRef<HTMLDivElement>(null);

  const rename = () => {
    const clean = text.trim();
    if (clean.length < 2) {
      toast("A section needs a name of 2 letters or more.", { tone: "bad" });
      return;
    }
    setLocal((s) => ({ sectionNames: { ...s.sectionNames, [id]: clean } }));
    setEditing(false);
    if (clean !== name) toast(`Renamed to ${clean}`, { tone: "ok", action: { label: "Undo", onClick: () => setLocal((s) => ({ sectionNames: { ...s.sectionNames, [id]: name } })) } });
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
      aria-roledescription="Movable section"
      onDragStart={() => {
        from.current = readLocal().sectionOrder.length ? readLocal().sectionOrder : [];
        setDragging(true);
      }}
      onDragEnd={() => {
        setDragging(false);
        onMoved(from.current);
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
      <span className="muted" style={{ fontSize: "14px" }}>
        {plural(count, "item")}
      </span>
      {!dragging && (
        <button type="button" data-edit="" tabIndex={-1} aria-label={`Rename ${name}`} title="Rename (Enter)" onClick={() => { setText(name); setEditing(true); }} style={{ border: 0, background: "transparent", padding: 4, margin: -4, display: "flex", color: "inherit" }}>
          <Icon name="edit" size={18} />
        </button>
      )}
    </Reorder.Item>
  );
}

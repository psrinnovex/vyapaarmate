"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  dayStart,
  FESTIVAL_LIMITS,
  festivalDate,
  festivalDay,
  festivalFor,
  festivalProblem,
  festivalTitle,
  iconFor,
  iconPath,
  isReadyArt,
  plannedFrom,
  READY_ART,
  READY_FESTIVALS,
  SEE_KIND,
  startsFor,
  themeName,
  toPlan,
  type Festival,
  type ReadyArt,
  type ReadyFestival
} from "@/features/festivals";
import { PLATFORM_DEFAULTS, type AppName } from "@/features/platform";
import { refreshPlatform } from "@/features/platform-live";
import { plural } from "@/features/sync/format";
import { istDay, type ShopKind } from "@/features/sync/model";
import { useNow } from "@/features/sync/react";
import type { StreetShop } from "@/features/festival-street";
import { FestivalStrip } from "@/screens/console/parts/festival";
import { FestivalCard } from "@/screens/shop/parts/festival";
import type { LookBoard } from "@/server/admin/look";
import { Seg, SEG_STYLE, Sheet, Tick, toast, UploadVeil, usePhotoUpload } from "@/ui/vm";
import { useCan } from "./can";
import { dm } from "./kit";
import { Card, EditButton, Field, Form, type Send } from "./settings-kit";
import { adminCall, useAdminGet } from "./team-live";

/**
 * A26 Icon and festivals: the icon each app has every day, and the festivals that bring their own icon
 * and a line for customers and businesses. The server checks every change (server/admin/look.ts) and it
 * is live on the website and in the apps at once.
 */

const DAY = 86_400_000;
/** The street in the previews; customers see the shops near them. */
const SAMPLE: StreetShop[] = [
  { id: "1", name: "Tiffin centre", kind: "tiffin", closed: false },
  { id: "2", name: "Bakery", kind: "bakery", closed: false },
  { id: "3", name: "Salon", kind: "salon", closed: true },
  { id: "4", name: "Kirana", kind: "kirana", closed: false },
];
const APPS: AppName[] = ["customer", "business"];
const APP_NAME: Record<AppName, string> = { customer: "VyapaarMate", business: "VyapaarMate Business" };
const KINDS = Object.keys(SEE_KIND) as ShopKind[];
const FEW = 6;
const listed = new Intl.ListFormat("en-IN");

function IconPicture({ app, icon, size = 56 }: { app: AppName; icon: string | null; size?: number }) {
  return <img src={iconPath(app, icon)} alt="" width={size} height={size} loading="lazy" className="look-icon" style={{ width: size, height: size }} />;
}

// ---------------------------------------------------------------- a picture from this computer

/** Uploads a picture for an icon and shows it as phones cut it: a rounded square and a circle. */
function UploadIcon({ icon, onIcon, children = "Upload a picture" }: { icon: string | null; onIcon: (ref: string) => void; children?: ReactNode }) {
  const file = useRef<HTMLInputElement>(null);
  const { state, upload, retry } = usePhotoUpload("app-icon", null);
  const picture = state.preview ?? (icon && !isReadyArt(icon) ? iconPath("customer", icon, 512) : null);
  const take = (ref: string | null) => ref && onIcon(ref);
  return (
    <div>
      {picture && (
        <div className="look-cuts">
          <span style={{ borderRadius: 21 }}>
            <img src={picture} alt="Your picture as a rounded square" />
            <UploadVeil state={state} onRetry={() => void retry().then(take)} />
          </span>
          <span style={{ borderRadius: "50%" }}>
            <img src={picture} alt="Your picture cut to a circle" />
          </span>
        </div>
      )}
      <button type="button" className="btn out sm" onClick={() => file.current?.click()}>
        {picture ? "Choose another picture" : children}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Picture for the icon"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) void upload(chosen).then(take);
        }}
      />
    </div>
  );
}

const PICTURE_RULES = "Square, 512 px or larger, PNG, JPG or WebP. Keep the drawing in the middle, because some phones cut icons to a circle. Use only art VyapaarMate owns or has a licence for, without the national flag or emblem or a party's symbol.";

function IconForm({ app, icons, send, onClose }: { app: AppName; icons: LookBoard["icons"]; send: Send; onClose: () => void }) {
  const [icon, setIcon] = useState<string | null>(null);
  const [both, setBoth] = useState(false);
  const other: AppName = app === "customer" ? "business" : "customer";
  return (
    <Form
      title={`Icon of ${APP_NAME[app]}`}
      lead={PICTURE_RULES}
      save="Use this icon"
      problem={icon ? null : "Upload a picture first"}
      onClose={onClose}
      onSave={() => send({ part: "icon", apps: both ? APPS : [app], icon }, "The icon is live")}
    >
      <UploadIcon icon={icon ?? icons[app]} onIcon={setIcon} />
      <Tick on={both} onChange={setBoth}>
        Use it for {APP_NAME[other]} too
      </Tick>
    </Form>
  );
}

// ---------------------------------------------------------------- a festival

const BLANK: ReadyArt = "celebration";
const blank = (now: number): Omit<Festival, "id"> => {
  const day = dayStart(istDay(now + 7 * DAY));
  return { name: "", day, from: day - DAY, until: day + DAY, prepare: 7, art: BLANK, icons: { customer: BLANK, business: BLANK }, customers: { text: "", kind: null }, businesses: { text: "" } };
};

function FestivalForm({ id, start, send, onClose }: { id: string | null; start: Omit<Festival, "id">; send: Send; onClose: () => void }) {
  const [opened] = useState(() => Date.now());
  const now = useNow(60_000) || opened;
  const [f, setF] = useState(start);
  const [prepare, setPrepare] = useState(String(start.prepare));
  // Kept while a side is off, so turning it on again brings the words back.
  const [said, setSaid] = useState({ customers: start.customers ?? { text: "", kind: null }, businesses: start.businesses ?? { text: "" } });
  const put = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));
  const value: Omit<Festival, "id"> = { ...f, prepare: /^\d+$/.test(prepare) ? Number(prepare) : -1, customers: f.customers && said.customers, businesses: f.businesses && said.businesses };
  const own = [f.icons.customer, f.icons.business].find((icon) => icon && !isReadyArt(icon)) ?? null;

  /** Another theme brings its icon wherever a theme's icon was chosen, and its name when none was written. */
  const theme = (art: ReadyArt) =>
    setF((old) => ({
      ...old,
      art,
      name: !old.name.trim() || old.name === themeName(old.art) ? (art === BLANK ? "" : themeName(art)) : old.name,
      icons: { customer: isReadyArt(old.icons.customer) ? art : old.icons.customer, business: isReadyArt(old.icons.business) ? art : old.icons.business }
    }));
  /** Moving the day moves the days around it. */
  const moveTo = (date: string) => {
    const day = dayStart(date);
    if (Number.isFinite(day)) setF((old) => ({ ...old, day, from: old.from + day - old.day, until: old.until + day - old.day }));
  };
  const pick = (key: "from" | "until", date: string) => {
    const at = dayStart(date);
    if (Number.isFinite(at)) put({ [key]: key === "until" ? at + DAY : at });
  };
  const moon = READY_FESTIVALS.find((r) => r.art === f.art)?.moon;
  const title = festivalTitle({ name: f.name.trim() || "Festival", day: f.day }, now);

  return (
    <Form
      title={id ? "Change the festival" : "Plan a festival"}
      lead="It starts and ends by itself, in India time"
      save={id ? "Save" : "Plan it"}
      problem={festivalProblem(value, now)}
      onClose={onClose}
      onSave={() => send({ part: "festival", id, value }, id ? "Festival changed" : `${f.name.trim()} is planned`)}
    >
      <Field label="Festival" value={f.name} maxLength={FESTIVAL_LIMITS.name} placeholder="For example: VyapaarMate's birthday" onChange={(name) => put({ name })} />
      <Field label="Day" type="date" min={istDay(now)} max={istDay(now + 400 * DAY)} value={festivalDate(f.day)} onChange={moveTo} hint={moon ? "This one depends on the moon. Check the day when it is announced" : undefined} />

      <fieldset>
        <legend className="d">Icon</legend>
        <div className="look-themes" role="radiogroup" aria-label="Theme">
          {READY_ART.map((art) => (
            <label key={art} title={themeName(art)}>
              <input type="radio" name="theme" className="sr-only" checked={f.art === art} onChange={() => theme(art)} />
              <IconPicture app="customer" icon={art} size={48} />
              <span>{themeName(art)}</span>
            </label>
          ))}
        </div>
        {APPS.map((app) => (
          <div key={app} className="look-app">
            <IconPicture app={app} icon={f.icons[app]} />
            <div>
              <b>{APP_NAME[app]}</b>
              <Seg
                label={`Icon of ${APP_NAME[app]}`}
                items={["Festival icon", "Everyday icon"]}
                index={f.icons[app] ? 0 : 1}
                onChange={(i) => put({ icons: { ...f.icons, [app]: i ? null : (own ?? f.art) } })}
                {...SEG_STYLE}
              />
            </div>
          </div>
        ))}
        <UploadIcon icon={own} onIcon={(ref) => setF((old) => ({ ...old, icons: old.icons.customer || old.icons.business ? { customer: old.icons.customer && ref, business: old.icons.business && ref } : { customer: ref, business: ref } }))}>
          Upload your own icon instead
        </UploadIcon>
        {own && (
          <button type="button" className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => put({ icons: { customer: f.icons.customer && f.art, business: f.icons.business && f.art } })}>
            Back to the {themeName(f.art)} icon
          </button>
        )}
        <div className="set-pair">
          <Field label="Shown from" type="date" max={festivalDate(f.day)} value={festivalDate(f.from)} onChange={(v) => pick("from", v)} />
          <Field label="Last day" type="date" min={festivalDate(f.day)} value={festivalDate(f.until - DAY)} onChange={(v) => pick("until", v)} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="d">Customers</legend>
        <Tick on={!!f.customers} onChange={(on) => put({ customers: on ? said.customers : null })}>
          Tell customers, above the shops near them
        </Tick>
        {f.customers && (
          <>
            <Field
              label="What they read"
              multiline
              rows={2}
              maxLength={FESTIVAL_LIMITS.text}
              placeholder="For example: Order sweets a day or two early, before shops get busy"
              value={said.customers.text}
              onChange={(text) => setSaid({ ...said, customers: { ...said.customers, text } })}
              hint={`${said.customers.text.length} of ${FESTIVAL_LIMITS.text} letters`}
            />
            <label className="lbl">
              Button
              <span className="inp" style={{ height: 48 }}>
                <select value={said.customers.kind ?? ""} onChange={(e) => setSaid({ ...said, customers: { ...said.customers, kind: (e.target.value || null) as ShopKind | null } })}>
                  <option value="">No button</option>
                  {KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {SEE_KIND[kind]}
                    </option>
                  ))}
                </select>
              </span>
              <span className="hint">Shown to customers with such a shop near them</span>
            </label>
            <FestivalCard festival={{ ...value, name: f.name.trim() || "Festival", customers: { ...said.customers, text: said.customers.text.trim() || "What customers read shows here" } }} now={now} shops={SAMPLE} onSee={() => undefined} />
          </>
        )}
      </fieldset>

      <fieldset>
        <legend className="d">Businesses</legend>
        <Tick on={!!f.businesses} onChange={(on) => put({ businesses: on ? said.businesses : null })}>
          Tell shop owners, on their counter
        </Tick>
        {f.businesses && (
          <>
            <Field label="Days before the festival" inputMode="numeric" value={prepare} onChange={(v) => setPrepare(v.replace(/\D/g, "").slice(0, 2))} hint={`0 to ${FESTIVAL_LIMITS.prepare} days, so they have time to get ready`} />
            <Field
              label="What they read"
              multiline
              rows={4}
              maxLength={FESTIVAL_LIMITS.text}
              placeholder="For example: Mark whether you are open that day"
              value={said.businesses.text}
              onChange={(text) => setSaid({ ...said, businesses: { text } })}
              hint={`${said.businesses.text.length} of ${FESTIVAL_LIMITS.text} letters. Setting the day's hours, an offer and a WhatsApp message are added for each shop`}
            />
            <FestivalStrip title={title} line="Open that day, with the shop's own hours" art={value.art} shop={SAMPLE[0]}>
              <span className="btn ink sm" aria-hidden>
                Get ready
              </span>
            </FestivalStrip>
          </>
        )}
      </fieldset>
    </Form>
  );
}

// ---------------------------------------------------------------- the page

type Open = { do: "icon" | "own"; app: AppName } | { do: "plan"; id: string | null; start: Omit<Festival, "id"> } | { do: "all" } | { do: "remove"; festival: Festival } | null;

const lastDay = (f: Pick<Festival, "until">) => f.until - DAY;
const shownLine = (f: Omit<Festival, "id">) => {
  const icon = f.icons.customer || f.icons.business;
  const days = f.from === lastDay(f) ? dm(f.from) : `${dm(f.from)} to ${dm(lastDay(f))}`;
  const told = f.businesses ? `businesses told from ${dm(startsFor({ id: "", ...f }, "business"))}` : "businesses not told";
  return `${icon ? "Icon" : "Card"} ${days}, ${told}`;
};

/** The first few of a long list, and a button for the rest. */
function Few<T>({ items, row }: { items: readonly T[]; row: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="look-list">{(all ? items : items.slice(0, FEW)).map(row)}</ul>
      {items.length > FEW && (
        <button type="button" className="btn ghost sm" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show ${items.length - FEW} more`}
        </button>
      )}
    </>
  );
}

function ReadyRow({ ready, can, onPlan }: { ready: ReadyFestival; can: boolean; onPlan: () => void }) {
  const name = themeName(ready.art);
  const note = [ready.where && `Mostly in ${ready.where}`, ready.moon && "Depends on the moon, check the day"].filter(Boolean).join(". ");
  return (
    <li className="look-row">
      <IconPicture app="customer" icon={ready.art} size={40} />
      <div>
        <b>{name}</b>
        <p className="muted">{festivalDay(dayStart(ready.date))}</p>
        {note && <p className="muted">{note}</p>}
      </div>
      {can && (
        <EditButton label={`Plan ${name}`} onClick={onPlan}>
          Plan
        </EditButton>
      )}
    </li>
  );
}

export function LookBoardView() {
  const { data, error, reload } = useAdminGet<LookBoard>("/api/v2/admin/look", 60_000);
  const now = useNow(60_000);
  const can = useCan()("platform.look");
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const send: Send = async (change, done) => {
    await adminCall("/api/v2/admin/look", "POST", change);
    toast(done, { tone: "ok" });
    reload();
    void refreshPlatform(true);
  };
  if (!data || !now) return <p className="muted" role={error ? "alert" : undefined} style={{ fontSize: 15, marginTop: 16 }}>{error ?? "Loading"}</p>;

  const { icons, festivals, changed } = data;
  const facts = { ...PLATFORM_DEFAULTS, icons, festivals };
  const left = toPlan(festivals, now);
  const everywhere = left.filter((r) => !r.where);
  const some = left.filter((r) => r.where);
  const plan = (ready: ReadyFestival) => () => setOpen({ do: "plan", id: null, start: plannedFrom(ready) });
  const iconLine = (app: AppName) => {
    const shown = iconFor(app, now, facts);
    const every = icons[app] ? "Your picture" : "VyapaarMate's own icon";
    const by = shown !== icons[app] && festivals.find((f) => f.icons[app] === shown && f.from <= now);
    return by ? `The ${by.name} icon until ${dm(lastDay(by))}, then ${icons[app] ? "your picture" : "VyapaarMate's own icon"}` : `${every}, every day`;
  };

  return (
    <>
      <div className="set-cols">
        <div>
          <Card
            id="icon"
            title="App icon"
            note="Changes at once on the website, in the browser tab, inside both apps and in emails. Phones only let an app switch between icons that came with it, so a new picture reaches the home screen with the next app version"
            changed={changed.icons}
          >
            {APPS.map((app) => (
              <div key={app} className="look-row">
                <IconPicture app={app} icon={iconFor(app, now, facts)} />
                <div>
                  <b>{APP_NAME[app]}</b>
                  <p className="muted">{iconLine(app)}</p>
                </div>
                {can && (
                  <span className="set-actions">
                    {icons[app] && (
                      <EditButton danger label={`Remove your picture from ${APP_NAME[app]}`} onClick={() => setOpen({ do: "own", app })}>
                        Remove
                      </EditButton>
                    )}
                    <EditButton label={`Change the icon of ${APP_NAME[app]}`} onClick={() => setOpen({ do: "icon", app })}>
                      Change
                    </EditButton>
                  </span>
                )}
              </div>
            ))}
          </Card>
          <Card
            id="festivals"
            title="Planned festivals"
            note="Each brings its icon to both apps and tells customers and shop owners, then ends by itself. On an Android phone or iPhone the app offers the festival icon, and the person decides"
            action={
              can && (
                <EditButton onClick={() => setOpen({ do: "plan", id: null, start: blank(now) })}>Make your own</EditButton>
              )
            }
            changed={changed.festivals}
          >
            {festivals.length === 0 && <p className="look-none muted">Nothing planned yet. Plan the festivals beside this, or make your own</p>}
            <Few
              items={festivals}
              row={(f) => {
                const on = [f.from <= now && f.icons.customer && "Icon on", festivalFor("customer", now, facts)?.id === f.id && "Customers see it", festivalFor("business", now, facts)?.id === f.id && "Businesses see it"].filter(Boolean);
                return (
                  <li key={f.id} className="look-row">
                    <IconPicture app="customer" icon={f.icons.customer ?? f.art} size={40} />
                    <div>
                      <b>{f.name}</b>
                      <p className="muted">{festivalDay(f.day)}</p>
                      <p className="muted">{shownLine(f)}</p>
                      {on.length > 0 && (
                        <p className="look-on">
                          {on.map((what) => (
                            <span key={String(what)} className="chip ok">
                              {what}
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                    {can && (
                      <span className="set-actions">
                        <EditButton danger label={`Remove ${f.name}`} onClick={() => setOpen({ do: "remove", festival: f })}>
                          Remove
                        </EditButton>
                        <EditButton
                          label={`Change ${f.name}`}
                          onClick={() => {
                            const { id, ...start } = f;
                            setOpen({ do: "plan", id, start });
                          }}
                        >
                          Change
                        </EditButton>
                      </span>
                    )}
                  </li>
                );
              }}
            />
          </Card>
        </div>
        <div>
          <Card
            id="ready"
            title="Festivals ready to plan"
            note="Each has its own icon and words written for customers and businesses. Check a day before you plan it, because states can keep a festival on another day"
            action={
              can &&
              everywhere.length > 1 && (
                <button type="button" className="btn signal sm" onClick={() => setOpen({ do: "all" })}>
                  Plan all {everywhere.length}
                </button>
              )
            }
          >
            {everywhere.length === 0 && <p className="look-none muted">All of these are planned</p>}
            <Few items={everywhere} row={(ready) => <ReadyRow key={ready.art} ready={ready} can={can} onPlan={plan(ready)} />} />
          </Card>
          {some.length > 0 && (
            <Card id="some-states" title="Kept in some states" note="Everyone using the apps would see these, so plan the ones that suit where your shops are">
              <Few items={some} row={(ready) => <ReadyRow key={ready.art} ready={ready} can={can} onPlan={plan(ready)} />} />
            </Card>
          )}
        </div>
      </div>

      <Sheet open={open !== null} onClose={close} label={open?.do === "icon" || open?.do === "own" ? "App icon" : "Festivals"} dialog>
        {open?.do === "icon" && <IconForm app={open.app} icons={icons} send={send} onClose={close} />}
        {open?.do === "own" && (
          <Form title="Put VyapaarMate's own icon back?" lead={`${APP_NAME[open.app]} goes back to the icon it came with`} save="Put it back" onClose={close} onSave={() => send({ part: "icon", apps: [open.app], icon: null }, "VyapaarMate's own icon is back")} />
        )}
        {open?.do === "plan" && <FestivalForm id={open.id} start={open.start} send={send} onClose={close} />}
        {open?.do === "all" && (
          <Form
            title={`Plan ${plural(everywhere.length, "festival")}?`}
            lead={`Each brings its own icon and words, from ${themeName(everywhere[0]?.art ?? BLANK)} on. ${everywhere.some((r) => r.moon) ? `${listed.format(everywhere.filter((r) => r.moon).map((r) => themeName(r.art)))} go by the moon, so check their days when they are announced. ` : ""}You can change or remove any of them later.`}
            save="Plan them"
            onClose={close}
            onSave={() => send({ part: "ready", arts: everywhere.map((r) => r.art) }, `${plural(everywhere.length, "festival")} planned`)}
          />
        )}
        {open?.do === "remove" && (
          <Form title={`Remove ${open.festival.name}?`} lead="Its icon and its words go from the website and the apps within a few minutes" save="Remove" danger onClose={close} onSave={() => send({ part: "remove", id: open.festival.id }, `${open.festival.name} removed`)} />
        )}
      </Sheet>
    </>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { cleanPhone, phonePattern } from "@/features/sync/model";
import { failWords, templateSends, templateWords, WA_KINDS, WA_KIND_NAME, type WhatsAppStatus, type WhatsAppTest } from "@/features/whatsapp-setup";
import type { ConsoleSettings } from "@/server/admin/settings";
import { Sheet, Switch, toast } from "@/ui/vm";
import { dm } from "./kit";
import { Card, Copy, EditButton, Fact, Field, Form, type Send } from "./settings-kit";

/**
 * WhatsApp in Settings (A20): an Admin pastes Meta's keys once and the server does the rest
 * (server/admin/whatsapp.ts). The card shows how each part stands, and what still needs a person.
 */

type WhatsApp = NonNullable<ConsoleSettings["edit"]["whatsapp"]>;
type Open = "keys" | "number" | "pin" | "by-hand" | "test" | "remove" | null;

function KeysForm({ now, send, onClose }: { now: WhatsApp | null; send: Send; onClose: () => void }) {
  const [value, setValue] = useState({ appId: now?.ids?.appId ?? "", secret: "", wabaId: now?.ids?.wabaId ?? "", token: "" });
  const set = (key: keyof typeof value) => (v: string) => setValue({ ...value, [key]: v });
  return (
    <Form
      title={now ? "Change WhatsApp keys" : "Connect WhatsApp"}
      lead="We check these with Meta, store them locked and never show them again. Then the number, the webhook and the three message templates are set up for you"
      save="Check and connect"
      code
      problem={Object.values(value).every((v) => v.trim()) ? null : "Fill in all four"}
      onClose={onClose}
      onSave={(code) => send({ part: "whatsapp", value, code }, "WhatsApp keys saved")}
    >
      <Field label="App ID" value={value.appId} onChange={set("appId")} inputMode="numeric" autoComplete="off" spellCheck={false} hint="At developers.facebook.com, at the top of your app's page. Use an app made only for VyapaarMate" />
      <Field label="App secret" type="password" value={value.secret} onChange={set("secret")} autoComplete="new-password" spellCheck={false} hint="In the same app, under App settings, Basic" />
      <Field label="WhatsApp Business Account ID" value={value.wabaId} onChange={set("wabaId")} inputMode="numeric" autoComplete="off" spellCheck={false} hint="In Business settings, under Accounts, WhatsApp accounts" />
      <Field label="Access token" type="password" value={value.token} onChange={set("token")} autoComplete="new-password" spellCheck={false} hint="In Business settings, under System users, Generate token. Tick whatsapp_business_messaging and whatsapp_business_management, and choose Never for when it ends" />
    </Form>
  );
}

function NumberForm({ now, numbers, send, onClose }: { now: WhatsApp; numbers: WhatsAppStatus["numbers"]; send: Send; onClose: () => void }) {
  const [phoneId, setPhoneId] = useState(numbers.some((n) => n.id === now.phoneId) ? now.phoneId! : "");
  return (
    <Form title="Number messages go from" lead="It is registered for VyapaarMate when you save, so it can't be used in the WhatsApp app" save="Use this number" problem={phoneId ? null : "Choose a number"} onClose={onClose} onSave={() => send({ part: "whatsapp-number", phoneId }, "Number saved")}>
      <label className="lbl">
        Number
        <span className="inp" style={{ height: 48 }}>
          <select value={phoneId} onChange={(e) => setPhoneId(e.target.value)}>
            <option value="" disabled>Choose a number</option>
            {numbers.map((n) => <option key={n.id} value={n.id}>{[n.number, n.name].filter(Boolean).join(", ")}</option>)}
          </select>
        </span>
      </label>
    </Form>
  );
}

function PinForm({ send, onClose }: { send: Send; onClose: () => void }) {
  const [pin, setPin] = useState("");
  return (
    <Form title="Two-step PIN of the number" lead="Set earlier for this number in WhatsApp Manager. If nobody knows it, turn two-step verification off there and press Check again" save="Save" problem={pin.length === 6 ? null : "The PIN has 6 digits"} onClose={onClose} onSave={() => send({ part: "whatsapp-pin", pin }, "PIN saved")}>
      <Field label="PIN" value={pin} onChange={(v) => setPin(v.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="6 digits" />
    </Form>
  );
}

function TestForm({ send, onClose }: { send: Send; onClose: () => void }) {
  const [phone, setPhone] = useState("");
  return (
    <Form title="Send a test" lead="One order update to your own WhatsApp. The card shows when it is delivered and read" save="Send" problem={phonePattern.test(cleanPhone(phone)) ? null : "Enter a 10-digit Indian mobile number"} onClose={onClose} onSave={() => send({ part: "whatsapp-test", phone }, "Test sent")}>
      <Field label="Mobile number" value={phone} onChange={setPhone} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" />
    </Form>
  );
}

const TEST: Record<WhatsAppTest["status"], string> = { sent: "Sent, not delivered yet", delivered: "Delivered", read: "Read", failed: "Not delivered" };

/** Whether messages go, in one line. */
function going(status: WhatsAppStatus | null, sends: boolean): { v: string; tone?: "bad" | "muted" } {
  if (!status) return { v: "Meta didn't answer yet", tone: "muted" };
  if (status.sending === "BLOCKED") return { v: "Stopped by Meta", tone: "bad" };
  if (!sends) return { v: "Not yet, the number isn't ready", tone: "bad" };
  const waiting = WA_KINDS.filter((kind) => kind !== "code" && !templateSends(status.templates[kind]));
  if (waiting.length === 2) return { v: "Once Meta approves the templates", tone: "muted" };
  return { v: waiting.length ? `${templateSends(status.templates.update) ? "Order updates go" : "Offers go"}, the rest waits for Meta` : "Order updates and offers go" };
}

export function WhatsAppCard({ data, send, when, allowed }: { data: ConsoleSettings; send: Send; when: (at: number | null) => string; allowed: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setOpen(null);
  const now = data.edit.whatsapp;
  const status = now?.status ?? null;
  const run = async (change: Record<string, unknown>, done: string) => {
    setBusy(true);
    await send(change, done).catch((e: Error) => toast(e.message, { tone: "bad" }));
    setBusy(false);
  };
  const sheet = (key: Open, label: string, body: ReactNode) => (
    <Sheet open={open === key} onClose={close} label={label} dialog>
      {body}
    </Sheet>
  );

  const problems: { title: string; text: string; does?: { label: string; open: Open } }[] = [];
  if (now) {
    const p = status?.problems ?? {};
    if (!now.opens) problems.push({ title: "Keys", text: "The saved keys can't be opened any more. Paste them again", does: { label: "Change keys", open: "keys" } });
    if (p.keys) problems.push({ title: "Keys", text: p.keys, does: { label: "Change keys", open: "keys" } });
    if (p.number) problems.push({ title: "Number", text: p.number, does: status!.needsPin ? { label: "Enter PIN", open: "pin" } : !status!.number && status!.numbers.length ? { label: "Choose", open: "number" } : undefined });
    if (p.webhook) problems.push({ title: "Receipts and replies", text: p.webhook, does: now.byHand ? { label: "Do it by hand", open: "by-hand" } : undefined });
    if (p.templates) problems.push({ title: "Templates", text: p.templates });
    if (p.sending) problems.push({ title: "Sending", text: p.sending });
  }
  const goes = going(status, data.whatsapp);
  const code = status?.templates.code;

  return (
    <Card
      id="whatsapp"
      title="WhatsApp"
      note="Order updates, shops' offers and sign-in codes, from VyapaarMate's own number"
      changed={data.edit.changed.whatsapp}
      action={allowed && (now ? <span className="set-actions"><EditButton onClick={() => setOpen("remove")} danger>Disconnect</EditButton><EditButton onClick={() => setOpen("keys")}>Change keys</EditButton></span> : <button type="button" className="btn signal sm" onClick={() => setOpen("keys")}>Connect WhatsApp</button>)}
    >
      {!now && (
        <dl>
          <Fact k="Messages" v={data.whatsapp ? "Go, set up on the server" : "Not connected. Shops send each update from their own phone"} tone={data.whatsapp ? undefined : "bad"} />
        </dl>
      )}
      {problems.map((p) => (
        <div key={p.title + p.text} className="set-row">
          <div>
            <b>{p.title}</b>
            <p style={{ color: "#c21f1f" }}>{p.text}</p>
          </div>
          {allowed && p.does && <EditButton onClick={() => setOpen(p.does!.open)}>{p.does.label}</EditButton>}
        </div>
      ))}
      {now && (
        <>
          <dl>
            <Fact k="Messages" v={goes.v} tone={goes.tone} />
            {status?.number && (
              <Fact
                k="Number"
                v={
                  <>
                    <span translate="no">{[status.number.number, status.number.name].filter(Boolean).join(", ")}</span>
                    {allowed && status.numbers.length > 1 && <> <button type="button" className="set-copy" onClick={() => setOpen("number")}>Change</button></>}
                  </>
                }
              />
            )}
            {status && WA_KINDS.map((kind) => {
              const words = templateWords(status.templates[kind], kind === "code" && now.codes && status.codeRefused !== undefined);
              return <Fact key={kind} k={`${WA_KIND_NAME[kind]} template`} v={words.text} tone={words.tone === "bad" ? "bad" : words.tone === "wait" ? "muted" : undefined} />;
            })}
            {status && <Fact k="Receipts, replies and STOP" v={status.webhook ? "Reach VyapaarMate" : "Don't reach VyapaarMate"} tone={status.webhook ? undefined : "bad"} />}
            {status?.limit && <Fact k="Meta's daily limit" v={`${status.limit.toLocaleString("en-IN")} people, besides those who wrote first`} />}
            {status && <Fact k="Access token" v={status.tokenEnds ? `Ends on ${dm(status.tokenEnds)}` : "Has no end date"} tone={status.tokenEnds ? "bad" : undefined} />}
            <Fact k="Last word from WhatsApp" v={data.lastWhatsApp ? when(data.lastWhatsApp) : "None this week"} tone={data.lastWhatsApp ? undefined : "muted"} />
            {status?.test && <Fact k={`Test to the number ending ${status.test.to}`} v={status.test.status === "failed" ? failWords(status.test.code) : `${TEST[status.test.status]}, ${when(status.test.at)}`} tone={status.test.status === "failed" ? "bad" : undefined} />}
          </dl>
          <div className="set-row" style={{ marginTop: 0 }}>
            <div>
              <b>Sign-in codes on WhatsApp</b>
              <p className="muted">{!now.codes ? "Off: people sign in with a code by email" : templateSends(code) && data.whatsapp ? "People can sign in with their mobile number or by email" : "Starts by itself once Meta approves the template. Until then codes go by email"}</p>
            </div>
            <Switch on={now.codes} label="Sign-in codes on WhatsApp" disabled={!allowed || busy} onChange={(on) => void run({ part: "whatsapp-codes", on }, on ? "Codes go on WhatsApp too" : "Codes go by email only")} />
          </div>
          {allowed && (
            <div className="set-row" style={{ marginTop: 0, flexWrap: "wrap" }}>
              <div style={{ flex: "1 0 auto" }}>
                <p className="muted">{status ? `Checked with Meta ${when(status.checkedAt)}` : "Not checked with Meta yet"}</p>
              </div>
              <span className="set-actions">
                {data.whatsapp && templateSends(status?.templates.update) && <EditButton onClick={() => setOpen("test")}>Send a test</EditButton>}
                <button type="button" className="btn out sm" disabled={busy} onClick={() => void run({ part: "whatsapp-check" }, "Checked with Meta")}>{busy ? "Checking" : "Check again"}</button>
              </span>
            </div>
          )}
        </>
      )}

      {sheet("keys", "WhatsApp keys", <KeysForm now={now} send={send} onClose={close} />)}
      {now && status && sheet("number", "Number messages go from", <NumberForm now={now} numbers={status.numbers} send={send} onClose={close} />)}
      {sheet("pin", "Two-step PIN of the number", <PinForm send={send} onClose={close} />)}
      {sheet("test", "Send a test", <TestForm send={send} onClose={close} />)}
      {now?.byHand &&
        sheet(
          "by-hand",
          "Connect receipts by hand",
          <Form title="Connect receipts by hand" lead="At developers.facebook.com, open your app, then WhatsApp, Configuration, and press Edit under Webhook" save="I've saved it, check" onClose={close} onSave={() => send({ part: "whatsapp-check" }, "Checked with Meta")}>
            <dl style={{ margin: 0, fontSize: 15 }}>
              <Fact k="Callback URL" v={<>{now.byHand.url} <Copy text={now.byHand.url} /></>} />
              <Fact k="Verify token" v={<>{now.byHand.verify} <Copy text={now.byHand.verify} /></>} />
            </dl>
            <p className="hint">After saving, press Manage under Webhook fields and subscribe to messages, message_template_status_update, account_update and user_preferences</p>
          </Form>
        )}
      {sheet("remove", "Disconnect WhatsApp", <Form title="Disconnect WhatsApp?" lead="Order updates and offers stop going by themselves, and codes go by email only. The number and templates stay in your Meta account" save="Disconnect" danger code onClose={close} onSave={(c) => send({ part: "whatsapp", value: null, code: c }, "WhatsApp disconnected")} />)}
    </Card>
  );
}

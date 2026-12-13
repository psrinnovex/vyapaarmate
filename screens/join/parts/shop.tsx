"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Act, Icon, PhoneScreen, Seg, Sheet, toast } from "@/ui/vm";
import { transliterate, type SignScript } from "@/features/i18n/translit";
import { bankFor, CHECKS } from "./checks";
import { gstinPlaceError, panLegalError, panOfGstin } from "@/features/tax-ids";
import { Field, FormProvider, HoursField, MonthField, RadioRows, SwitchField, useLocalForm } from "./form";
import { PinEditor } from "@/screens/console/parts/shop-pin";
import { InlineHead, isFoodKind, joinStore, KINDS, legalNameOf, TitleHead, upiNameOf, useJoinForm, useStepNav, type Kind } from "./join";

function ContinueDock({ onClick, label = "Continue" }: { onClick: () => void; label?: string }) {
  return (
    <div style={{ display: "grid", gap: "8px" }}>
      <button type="button" className="btn signal lg" style={{ width: "100%" }} data-submit onClick={onClick}>
        {label}
      </button>
    </div>
  );
}

/** Kind of shop: one chip at a time; arrow keys move the choice. */
function KindChips({ value, onPick }: { value: Kind; onPick: (k: Kind) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = KINDS.findIndex((k) => k.value === value);
  const onKey = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const d = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    const next = (i + d + KINDS.length) % KINDS.length;
    onPick(KINDS[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="What kind of shop?" style={{ display: "flex", flexWrap: "wrap", gap: "6px", fontWeight: "600", fontSize: "14px" }}>
      {KINDS.map((k, i) => (
        <button
          key={k.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          className={`chip${i === index ? " ink" : ""}`}
          onClick={() => onPick(k.value)}
          onKeyDown={(event) => onKey(event, i)}
        >
          {k.label}
        </button>
      ))}
    </div>
  );
}

const SIGN_SCRIPTS: { id: SignScript; label: string }[] = [
  { id: "te", label: "Telugu" },
  { id: "kn", label: "Kannada" },
  { id: "hi", label: "Hindi" }
];

/** The script of a name already written, else the language the site is shown in, else Telugu. */
function defaultScript(local: string): SignScript {
  if (/[\u0C80-\u0CFF]/.test(local)) return "kn";
  if (/[\u0900-\u097F]/.test(local)) return "hi";
  if (/[\u0C00-\u0C7F]/.test(local)) return "te";
  const lang = typeof document !== "undefined" ? document.documentElement.lang : "";
  return lang === "kn" ? "kn" : lang === "hi" || lang === "mr" ? "hi" : "te";
}

/** B03: the shop, with a live signboard preview. */
export function ShopStep() {
  const { data, form } = useJoinForm();
  const script: SignScript = data.signScript ?? defaultScript(data.shopLocal);
  const go = useStepNav();
  const submit = () => {
    if (!form.validateAll()) return;
    if (!joinStore.get().geo) {
      toast("Set your shop's pin, so customers nearby can find you", { tone: "bad", ms: 4500 });
      document.getElementById("shop-pin")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    go(joinStore.get().kind === "clinic" ? "/join/legal/clinic" : "/join/legal");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen area="join" pad="48px 20px 0" bottom={<ContinueDock onClick={submit} />}>
        <InlineHead back="/join/verify" step={3} />
        <h1 className="d" style={{ fontSize: "30px", marginTop: "8px" }}>
          Your shop
        </h1>
        <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
          <Field
            name="shopName"
            placeholder="Sri Sai Tiffins"
            label="Shop name in English"
            check={(v) => (v.trim().length < 2 ? "Add your shop's name." : null)}
            type="text"
            autoComplete="organization"
            onValue={(v) => {
              if (!joinStore.get().localByHand) joinStore.set({ shopLocal: transliterate(v, script) });
            }}
          />
          <div className="lbl">
            Signboard language
            <Seg
              label="Signboard language"
              items={SIGN_SCRIPTS.map((x) => x.label)}
              index={SIGN_SCRIPTS.findIndex((x) => x.id === script)}
              onChange={(i) => {
                const next = SIGN_SCRIPTS[i].id;
                joinStore.set({ signScript: next, ...(data.localByHand ? {} : { shopLocal: transliterate(data.shopName, next) }) });
              }}
            />
          </div>
          <Field
            name="shopLocal"
            placeholder={transliterate("Sri Sai Tiffins", script)}
            label={`Shop name in ${SIGN_SCRIPTS.find((x) => x.id === script)?.label}`}
            type="text"
            style={{ fontWeight: "700" }}
            className="sign"
            readOnly={!data.localByHand}
            post={data.localByHand ? undefined : <Icon name="lock" size={16} />}
            hint={
              data.localByHand ? (
                "Type it the way your signboard spells it"
              ) : (
                <>
                  Written for you from the English name.{" "}
                  <Act onClick={() => joinStore.set({ localByHand: true })} style={{ fontWeight: 600 }}>
                    Fix the spelling
                  </Act>
                </>
              )
            }
          />
          <div className="lbl">
            What kind of shop?
            <KindChips value={data.kind} onPick={(kind) => joinStore.set({ kind })} />
          </div>
          <Field
            name="address" placeholder="Shop 4, Benz Circle Road, Vijayawada"
            label="Shop address"
            check="address"
            type="text"
            autoComplete="street-address"
            style={{ gap: "8px" }}
            pre={<Icon name="pin" size={18} />}
            hint="Customers see this address"
          />
          <Field name="pincode" placeholder="520010" label="Pincode" check="pincode" type="text" inputMode="numeric" autoComplete="postal-code" maxLength={6} transform="digits" style={{ maxWidth: "200px" }} />
          <div id="shop-pin" style={{ marginTop: "6px", display: "grid", gap: "8px", scrollMarginTop: "80px" }}>
            <p style={{ fontWeight: 600 }}>Shop pin</p>
            <PinEditor who="join" pin={data.geo} reach={data.reachKm} onPin={(geo) => joinStore.set({ geo })} onReach={(reachKm) => joinStore.set({ reachKm })} />
          </div>
          <HoursField name="hours" label="Opening hours" hint="Customers can order only while you are open" />
        </div>
        <div className="board" style={{ marginTop: "14px", maxWidth: "100%" }} aria-label="Your signboard preview">
          {data.shopLocal.trim() && (
            <span className="loc" style={{ fontSize: "16px" }}>
              {data.shopLocal}
            </span>
          )}
          <span className="en" style={{ fontSize: "15px" }}>
            {data.shopName.trim() || "Your shop"}
          </span>
        </div>
        <span className="muted" style={{ fontSize: "13px", marginLeft: "10px" }}>
          Your signboard preview
        </span>
      </PhoneScreen>
    </FormProvider>
  );
}

/** B04: legal name, PAN, GST and FSSAI (food shops). */
export function LegalStep() {
  const { data, form } = useJoinForm();
  const go = useStepNav();
  const food = isFoodKind(data.kind);
  const submit = () => {
    if (form.validateAll()) go("/join/bank");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen area="join" pad="48px 20px 0" bottom={<ContinueDock onClick={submit} />}>
        <InlineHead back="/join/shop" step={4} />
        <h1 className="d" style={{ fontSize: "32px", marginTop: "16px" }}>
          Legal and tax
        </h1>
        <p style={{ fontSize: "15px", marginTop: "6px" }}>Customers see these on your page and receipts, as Indian e-commerce rules require</p>
        <div style={{ display: "grid", gap: "12px", marginTop: "14px" }}>
          <Field name="legalName" placeholder="Sri Sai Tiffins (Proprietor: Venkata Ramana)" label="Legal name" check="name" defaultValue={legalNameOf(data)} autoComplete="organization" />
          <Field name="pan" placeholder="ABCDE1234F" label="PAN" check="pan" also={(v) => panLegalError(v, legalNameOf(joinStore.get()))} type="text" transform="upper" maxLength={10} autoComplete="off" hint="We never ask for Aadhaar" />
          <div className="lbl">
            GST
            <RadioRows
              name="gst"
              label="GST"
              defaultValue="regular"
              options={[
                { value: "none", label: "Not registered for GST" },
                { value: "composition", label: "Composition scheme" },
                { value: "regular", label: "Registered, regular GST" }
              ]}
            />
          </div>
          {data.gst !== "none" && (
            <Field
              name="gstin" placeholder="37ABCDE1234F1ZZ"
              label="GSTIN"
              check="gstin"
              also={(v) => {
                const { pan: typed, address, pincode } = joinStore.get();
                const pan = typed.trim().toUpperCase();
                if (pan && !CHECKS.pan(pan) && panOfGstin(v) !== pan) return `This GSTIN belongs to PAN ${panOfGstin(v)}, not ${pan}. Check both.`;
                return gstinPlaceError(v, `${address} ${pincode}`);
              }}
              type="text"
              transform="upper"
              maxLength={15}
              style={{ justifyContent: "space-between" }}
              validPost={<span className="chip ok">Checked</span>}
            />
          )}
          <div className="lbl">
            FSSAI licence or registration (food shops)
            <Field name="fssai" placeholder="14-digit FSSAI number" label={<span className="sr-only">FSSAI number</span>} labelStyle={{ gap: 0 }} check={food ? "fssai" : "fssaiOptional"} type="text" inputMode="numeric" transform="digits" maxLength={17} />
            <MonthField name="fssaiTo" label={<span style={{ fontSize: "15px" }}>Valid till</span>} labelStyle={{ gap: "6px" }} check={(v) => (joinStore.get().fssai.replace(/\D/g, "") ? CHECKS.validTo(v) : null)} />
            <span className="hint">Required before food shops go live. We remind you before it expires.</span>
          </div>
        </div>
      </PhoneScreen>
    </FormProvider>
  );
}

/** B04, clinic version: GST is exempt and locked; the clinic registration number replaces FSSAI. */
export function LegalClinicStep() {
  const { data, form } = useJoinForm();
  const go = useStepNav();
  const submit = () => {
    if (form.validateAll()) go("/join/bank");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen
        area="join"
        pad="48px 18px 0"
        bottom={<ContinueDock onClick={submit} />}
      >
        <TitleHead back="/join/shop" title="Legal and tax" step={4} suffix={data.shopName.trim() || "your clinic"} />
        <Field name="legalName" placeholder="Sri Sai Tiffins (Proprietor: Venkata Ramana)" label="Legal name, as on PAN" check="name" defaultValue={legalNameOf(data)} autoComplete="organization" labelStyle={{ marginTop: "14px" }} style={{ height: "48px", gap: "8px" }} />
        <Field name="pan" placeholder="ABCDE1234F" label="PAN" check="pan" also={(v) => panLegalError(v, legalNameOf(joinStore.get()))} type="text" transform="upper" maxLength={10} labelStyle={{ marginTop: "14px" }} style={{ height: "48px", gap: "8px" }} />
        <Field
          name="clinicReg"
          label="Clinic registration number"
          check="clinicReg"
          type="text"
          placeholder="As on your certificate"
          labelStyle={{ marginTop: "14px" }}
          style={{ height: "48px", gap: "8px" }}
          hint="Needed in states with a clinic registration law, such as Andhra Pradesh. Leave blank if your state has none."
        />
        <div className="card" style={{ padding: "12px 14px", marginTop: "14px" }}>
          <p style={{ display: "flex", justifyContent: "space-between" }}>
            <b>GST</b>
            <span className="chip ok">Exempt, healthcare</span>
          </p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "4px" }}>
            Consultation receipts show &quot;healthcare service, exempt from GST&quot;. Locked for clinics.
          </p>
        </div>
        <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
          Each doctor&apos;s medical council registration is added in Doctors next. Their names and numbers appear on bookings and receipts.
        </div>
      </PhoneScreen>
    </FormProvider>
  );
}

/** Connecting Cashfree (Pro): the settlement bank account, checked by IFSC. */
function CashfreeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const owner = joinStore.get();
  const { form, vals } = useLocalForm({ holder: legalNameOf(owner), account: "", account2: "", ifsc: "" });
  const [busy, setBusy] = useState(false);
  const bank = bankFor(String(vals.ifsc ?? ""));
  const connect = () => {
    if (!form.validateAll()) return;
    setBusy(true);
    window.setTimeout(() => {
      const account = String(vals.account).replace(/\D/g, "");
      joinStore.set({ cashfree: { holder: String(vals.holder), account: account.slice(-4), ifsc: String(vals.ifsc), bank: bank ?? "" } });
      setBusy(false);
      onClose();
      toast("Cashfree connected. Payments will confirm by themselves.", { tone: "ok" });
    }, 1200);
  };
  return (
    <Sheet open={open} onClose={onClose} label="Connect Cashfree" dialog>
      <FormProvider form={form}>
        <div data-form style={{ display: "grid", gap: "12px" }}>
          <p className="d" style={{ fontSize: "24px" }}>
            Connect Cashfree
          </p>
          <p className="muted" style={{ fontSize: "14px", marginTop: "-6px" }}>
            Where Cashfree sends your money, the next working day. Demo: nothing is connected for real.
          </p>
          <Field name="holder" placeholder="Name on the bank account" label="Account holder" check="name" autoComplete="name" />
          <Field name="account" placeholder="Account number" label="Account number" check="account" inputMode="numeric" transform="digits" autoComplete="off" />
          <Field name="account2" placeholder="Type it again" label="Account number again" check={(v) => (v.replace(/\D/g, "") !== String(form.values.get("account") ?? "").replace(/\D/g, "") ? "The two account numbers don't match." : null)} inputMode="numeric" transform="digits" autoComplete="off" />
          <Field name="ifsc" placeholder="SBIN0001234" label="IFSC" check="ifsc" transform="upper" maxLength={11} autoComplete="off" hint={bank ? `${bank}, from the IFSC` : "On your cheque book or passbook"} />
          <button type="button" className={`btn signal lg${busy ? " busy" : ""}`} data-submit onClick={connect}>
            {busy ? "Connecting" : "Connect"}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Not now
          </button>
        </div>
      </FormProvider>
    </Sheet>
  );
}

/** B05: UPI ID (checked with a ₹1 test), cash, and Cashfree for Pro. */
export function BankStep() {
  const { data, form } = useJoinForm();
  const go = useStepNav();
  const [sheet, setSheet] = useState(false);
  const upiRef = useRef<HTMLDivElement>(null);
  const upiOk = !CHECKS.upi(data.upi);
  const submit = () => {
    if (form.validateAll()) go("/join/documents");
  };
  return (
    <FormProvider form={form}>
      <PhoneScreen area="join" pad="48px 18px 0" bottom={<ContinueDock onClick={submit} />}>
        <TitleHead back={data.kind === "clinic" ? "/join/legal/clinic" : "/join/legal"} title="Getting paid" step={5} />
        <div ref={upiRef}>
          <Field
            name="upi" placeholder="yourshop@okaxis"
            label="Your business UPI ID"
            check="upi"
            type="text"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            labelStyle={{ marginTop: "14px" }}
            style={{ height: "48px", gap: "8px" }}
            validPost={
              <span className="chip ok">
                <Icon name="check" size={14} />
                Name matched
              </span>
            }
          />
        </div>
        <p className="muted" style={{ fontSize: "14px", marginTop: "8px" }} aria-live="polite">
          {upiOk ? (
            <>
              We sent ₹1 to it; the name came back as <b style={{ color: "#000" }}>{upiNameOf(data)}</b>. Not you?{" "}
              <Act
                style={{ fontWeight: "600" }}
                onClick={() => {
                  const input = upiRef.current?.querySelector("input");
                  input?.focus();
                  input?.select();
                }}
              >
                Change
              </Act>
            </>
          ) : (
            "We send ₹1 to it and check the name it comes back with."
          )}
        </p>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
          <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
            <b style={{ fontWeight: "600" }}>Accept cash at the counter</b>
            <br />
            <span className="muted" style={{ fontSize: "14px" }}>
              Customers can choose Pay at the counter
            </span>
          </span>
          <SwitchField name="cash" defaultOn label="Accept cash at the counter" />
        </div>
        <div className="card" style={{ padding: "14px", marginTop: "12px" }}>
          <p style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>Automatic confirmation</b>
            {data.cashfree ? <span className="chip ok">Connected</span> : <span className="chip">Pro</span>}
          </p>
          <p style={{ fontSize: "14px", marginTop: "6px", lineHeight: "1.45" }}>
            {data.cashfree
              ? `Payments confirm by themselves. Settles to ${data.cashfree.bank} ••${data.cashfree.account}, the next working day.`
              : "Connect your own Cashfree account and payments confirm themselves, with cards and netbanking too. Money still settles to your bank, not to us."}
          </p>
          {data.cashfree ? (
            <button
              className="btn out sm"
              style={{ marginTop: "10px" }}
              type="button"
              onClick={() => {
                const before = data.cashfree;
                joinStore.set({ cashfree: null });
                toast("Cashfree disconnected", { action: { label: "Undo", onClick: () => joinStore.set({ cashfree: before }) } });
              }}
            >
              Disconnect
            </button>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
              <button className="btn ink sm" type="button" onClick={() => setSheet(true)}>
                Connect now
              </button>
              <button className="btn out sm" type="button" onClick={() => toast("Fine. Connect it any time from Settings, Getting paid.")}>
                Connect Cashfree later
              </button>
            </div>
          )}
        </div>
        <div className="panel" style={{ padding: "14px 16px", marginTop: "12px", fontSize: "14px", lineHeight: "1.5" }}>
          Customers pay your UPI ID directly. You tap Received when the money shows in your bank app, and the order says Confirmed by shop.
        </div>
      </PhoneScreen>
      <CashfreeSheet open={sheet} onClose={() => setSheet(false)} />
    </FormProvider>
  );
}

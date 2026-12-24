"use client";

import { useEffect, useState, type ReactNode } from "react";
import { askInvited, keepInvited, useInvited } from "@/features/invited";
import { guestKey, NOT_INVITED } from "@/features/launch";
import { usePlatform } from "@/features/platform-live";
import { syncMode } from "@/features/sync/runtime";
import Link from "@/ui/link";
import { Inp } from "@/ui/vm";

/** Asks for the number or email someone gave the team; the next step opens once the server finds it on the list. */
export function InviteCheck({ who = "customer" }: { who?: "shop" | "customer" }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const check = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setRefused(false);
    if (!guestKey(value)) return setError("Enter a 10-digit mobile number or an email like name@example.com");
    setError(null);
    setBusy(true);
    try {
      if (await askInvited(value)) keepInvited(value);
      else setRefused(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => void check(event)} noValidate style={{ display: "grid", gap: 16, maxWidth: 440 }}>
      <label className="lbl">
        Mobile number or email
        <Inp
          value={value}
          onChange={(event: { target: { value: string } }) => {
            setValue(event.target.value);
            setError(null);
            setRefused(false);
          }}
          autoComplete="username"
          autoCapitalize="none"
          placeholder="98765 43210"
          maxLength={120}
          invalid={!!error || refused}
          aria-describedby="invite-says"
          style={{ height: 52 }}
        />
        <span id="invite-says" className={error ? "field-error" : "hint"} role={error ? "alert" : undefined}>
          {error ?? "The one you gave the VyapaarMate team"}
        </span>
      </label>
      {refused && <NotInvited who={who} />}
      <button type="submit" className={`btn signal lg${busy ? " busy" : ""}`} aria-busy={busy}>
        Continue
      </button>
    </form>
  );
}

/** Said wherever someone who isn't on the list tries to come in. */
export function NotInvited({ who }: { who: "shop" | "customer" }) {
  return (
    <div className="panel" role="alert" style={{ padding: "14px 16px", fontSize: 15, lineHeight: 1.5, display: "grid", gap: 12, justifyItems: "start" }}>
      <p>{NOT_INVITED}</p>
      <Link className="btn out sm" href={`/pre-register?for=${who}`}>
        Pre-register
      </Link>
    </div>
  );
}

/** Whether what is inside may show: after launch always, before it only to someone invited or signed in as such. Null while it isn't known. */
export function useMayCome(): boolean | null {
  const { open } = usePlatform().launch;
  const invited = useInvited();
  const [entered, setEntered] = useState<boolean | null>(null);
  const ask = !open && syncMode() === "remote" && invited === "";
  useEffect(() => {
    if (!ask) return;
    let live = true;
    fetch("/api/v2/launch")
      .then((res) => (res.ok ? (res.json() as Promise<{ in: boolean }>) : { in: false }))
      .catch(() => ({ in: false }))
      .then((answer) => live && setEntered(answer.in));
    return () => {
      live = false;
    };
  }, [ask]);
  if (open || syncMode() !== "remote" || invited) return true;
  return invited === null ? null : entered;
}

/** Shows `children` to people who may come in, and `ask` to everyone else. */
export function InvitedOnly({ children, ask }: { children: ReactNode; ask: ReactNode }) {
  const may = useMayCome();
  return may === null ? null : may ? children : ask;
}

import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, useAccount } from "./account";
import { entryFor, type Entry, type EntryFacts } from "./entry";
import { usePlatform, usePlatformKnown } from "./platform";
import { restartSync, scopeFor } from "./runtime";

export type { Entry } from "./entry";

/** The account that was let in, for a launch without a connection. */
const KEY = "vm.launch.in";
const EVERY_MS = 60_000;

/**
 * Whether this phone may use the app now. While VyapaarMate is closed to the public the app asks the
 * server about the signed-in account, again each minute and when it comes back to the front, so
 * someone the team lets in gets in without signing in again.
 */
export function useEntry(): Entry {
  const known = usePlatformKnown();
  const { open } = usePlatform().launch;
  const { loaded, account } = useAccount();
  const id = account?.id ?? null;
  const [answer, setAnswer] = useState<EntryFacts["answer"]>(null);

  useEffect(() => {
    if (!known || open || !id) return;
    let gone = false;
    const ask = async () => {
      const now = await api<{ in: boolean }>("/api/v2/launch")
        .then((data) => data.in)
        .catch(async () => (await AsyncStorage.getItem(KEY).catch(() => null)) === id);
      if (gone) return;
      setAnswer((last) => (last?.account === id && last.in === now ? last : { account: id, in: now }));
      if (now) void AsyncStorage.setItem(KEY, id).catch(() => undefined);
    };
    void ask();
    const timer = setInterval(() => AppState.currentState === "active" && void ask(), EVERY_MS);
    const front = AppState.addEventListener("change", (state) => state === "active" && void ask());
    return () => {
      gone = true;
      clearInterval(timer);
      front.remove();
    };
  }, [known, open, id]);

  const entry = entryFor({ known, open, loaded, account: id, answer });
  // The server refused this phone's data while it was shut out: load it now.
  const was = useRef<Entry>("asking");
  useEffect(() => {
    if (entry === "open" && was.current === "shut") restartSync(scopeFor(account));
    if (entry !== "asking") was.current = entry;
  }, [entry, account]);
  return entry;
}

import { useEffect, useState } from "react";
import { router } from "expo-router";
import { demoBusinesses, type MyBusiness } from "@shared/sync/businesses";
import { DEMO_OWNER_SHOP } from "@shared/sync/seed";
import { listBusinesses, switchBusiness, SYNC_MODE, useAccount, useSnapshot, type Account } from "@/sync";
import { routes } from "@/routes";
import { openCounter } from "./after-sign-in";
import { REAL_JOIN } from "./join/logic";
import { joinStore, useJoin } from "./join/store";

/**
 * The businesses this account works on (an owner may run several, each checked by the VyapaarMate
 * team on its own), loaded again when the open business changes or `reload` is called. `list` is
 * null while loading; `failed` when the list couldn't load (offline).
 */
export function useMyBusinesses() {
  const { account } = useAccount();
  const { world } = useSnapshot();
  const join = useJoin();
  const [list, setList] = useState<MyBusiness[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const key = account ? `${account.id}:${account.shopId}:${round}` : "";
  useEffect(() => {
    if (SYNC_MODE === "demo" || !key) return;
    let live = true;
    listBusinesses()
      .then((found) => {
        if (!live) return;
        setList(found);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [key]);
  const reload = () => setRound((n) => n + 1);
  if (SYNC_MODE === "demo") {
    const current = account?.shopId ?? DEMO_OWNER_SHOP;
    return { list: demoBusinesses(world.shops, [DEMO_OWNER_SHOP, ...(join.shopId ? [join.shopId] : [])], current), failed: false, reload };
  }
  return { list, failed, reload };
}

/** The answers a signed-in owner starts another registration with: who they are is already known. */
function freshFor(account: Account) {
  return { ...REAL_JOIN, owner: account.name, phone: account.phone ?? "", email: account.email ?? "", adult: true, agree: true, phoneOk: true, emailOk: true };
}

/** Starts registering another business for this owner, at the shop details (steps 1 and 2 are done). */
export async function startAnotherBusiness(account: Account) {
  await joinStore.load();
  joinStore.set(freshFor(account));
  router.push(routes.business.join.shop);
}

/**
 * Opens one of the businesses on this phone: switches to it first if needed, then lands where it
 * belongs (the waiting screen while the team checks it, else the counter). A business still with the
 * team that this phone didn't register starts the waiting screen from what the server knows.
 */
export async function openBusiness(business: MyBusiness, account: Account) {
  if (business.id !== account.shopId) await switchBusiness(business.id);
  if (business.status !== "APPROVED") {
    await joinStore.load();
    if (joinStore.get().shopId !== business.id) {
      joinStore.set({
        ...freshFor(account),
        shopName: business.name,
        shopLocal: business.local,
        kind: (business.kind || REAL_JOIN.kind) as typeof REAL_JOIN.kind,
        shopId: business.id,
        review: business.status === "REJECTED" ? "changes" : "waiting",
        reviewNote: business.reviewNote,
        worldStatus: business.status,
      });
    }
  }
  await openCounter(business.status);
}

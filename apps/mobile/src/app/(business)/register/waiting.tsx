import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { date, time } from "@shared/sync/format";
import { Act, Arrive, Button, Chip, Headline, Panel, Screen, Text, toast } from "@/ui";
import { becomeOwnerOf, currentAccount, refresh, SYNC_MODE, useClock, useFollow, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { demoTeamReview } from "@/screens/business/join/demo";
import { DEMO_NOTE, docsList, reviewSnapOf, slugOf, upiNameOf } from "@/screens/business/join/logic";
import { JoinLoading, Stage, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";
import { useMyBusinesses } from "@/screens/business/businesses";

const titleCase = (s: string) => s.replace(/\b(\w)(\w*)/g, (_, a: string, b: string) => a + b.toLowerCase());

/**
 * B10 We are checking your shop: follows the new shop live until a VyapaarMate admin approves it
 * (or asks for changes). In the demo, the owner can play the team here.
 */
export default function RegisterWaiting() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  // Registered on another device: follow the signed-in owner's shop.
  const shopId = d.shopId ?? (SYNC_MODE === "remote" ? (currentAccount()?.shopId ?? null) : null);
  const followed = useFollow(shopId ? { shops: [shopId] } : null);
  const { world } = useSnapshot();
  const now = useClock(60_000);
  const [asking, setAsking] = useState<"approve" | "changes" | null>(null);
  const shop = shopId ? world.shops[shopId] : undefined;
  const status = shop?.status ?? null;
  // An owner of other businesses can run them while this one waits.
  const others = (useMyBusinesses().list ?? []).filter((b) => b.id !== shopId).length;

  // Real data: just after registering, the server makes this person the shop's owner; reload as them.
  useEffect(() => {
    if (SYNC_MODE === "remote" && shopId && currentAccount()?.shopId !== shopId) void becomeOwnerOf(shopId);
  }, [shopId]);

  // Only a new decision counts: a copy that hasn't caught up may still say PENDING. It waits for the
  // answers saved on this phone, so "what to fix" compares against them, not the empty defaults.
  useEffect(() => {
    if (!loaded) return;
    if (shopId && !joinStore.get().shopId) joinStore.set({ shopId });
    if ((status !== "APPROVED" && status !== "REJECTED") || status === joinStore.get().worldStatus) return;
    const cur = joinStore.get();
    if (status === "APPROVED") joinStore.set({ worldStatus: status, review: "approved", reviewAt: Date.now() });
    else joinStore.set({ worldStatus: status, review: "changes", reviewAt: Date.now(), reviewNote: shop?.reviewNote ?? "", reviewSnap: reviewSnapOf(cur) });
  }, [loaded, shopId, status, shop?.reviewNote]);

  if (!loaded) return <JoinLoading />;
  const approved = d.review === "approved";
  const changes = d.review === "changes";
  const slug = shop?.slug ?? slugOf(d.shopName || "");
  const sentAt = d.submittedAt;

  const demo = async (decision: "approve" | "changes") => {
    if (asking) return;
    setAsking(decision);
    if (shopId) await demoTeamReview(shopId, decision === "approve" ? "APPROVED" : "REJECTED", decision === "changes" ? DEMO_NOTE : undefined);
    const cur = joinStore.get();
    if (decision === "approve") {
      joinStore.set({ review: "approved", reviewAt: Date.now(), worldStatus: shopId ? "APPROVED" : cur.worldStatus });
      toast("Approved by the VyapaarMate team", { tone: "ok" });
    } else {
      joinStore.set({ review: "changes", reviewAt: Date.now(), reviewNote: DEMO_NOTE, worldStatus: shopId ? "REJECTED" : cur.worldStatus, reviewSnap: reviewSnapOf(cur) });
      router.push(routes.business.join.changes);
    }
    setAsking(null);
  };

  return (
    <Screen
      pad={[64, 16, 0]}
      onRefresh={refresh}
      dock={
        <>
          {approved && (
            <Button size="lg" full onPress={() => router.push(routes.business.join.ready)} testID="get-ready">
              Get your counter ready
            </Button>
          )}
          {changes && (
            <Button size="lg" full onPress={() => router.push(routes.business.join.changes)}>
              See what to fix
            </Button>
          )}
          {!approved && (
            <Button tone="out" full onPress={() => router.push(routes.business.join.shop)}>
              Edit my details
            </Button>
          )}
          <Button tone="ghost" full onPress={() => router.push(routes.business.help)}>
            Chat with us
          </Button>
        </>
      }
    >
      <Arrive key={d.review} from="fade">
        <Chip tone={approved ? "ok" : changes ? "bad" : "wait"} icon={approved ? "check" : undefined} height={32}>
          {approved ? "Approved" : changes ? "Needs changes" : "Waiting for approval"}
        </Chip>
      </Arrive>
      <Headline size={36} style={{ marginTop: 16 }} accessibilityLiveRegion="polite">
        {approved ? "Your shop is approved" : changes ? "A few things to fix" : "We are checking your shop"}
      </Headline>
      <Text style={{ marginTop: 8 }}>
        {approved
          ? "Your link is live. Set up the counter and share it."
          : changes
            ? "The team looked at your details and needs a couple of changes before your link goes live."
            : "Usually within one working day. You will get an email and a WhatsApp message when it is done."}
      </Text>
      <View style={{ marginTop: 24 }}>
        <Stage state="done" title="Details sent" sub={sentAt ? `${date(sentAt) === date(now) ? "Today" : date(sentAt)}, ${time(sentAt)}` : "Today"} />
        <Stage state="done" title="UPI ID checked" sub={`₹1 test payment matched the name ${titleCase(upiNameOf(d))}`} />
        <Stage
          state={approved ? "done" : changes ? "todo" : "now"}
          title="Documents and licences"
          sub={changes ? "Needs changes: see what to fix" : approved ? "Checked" : `${docsList(d)} being checked`}
        />
        <Stage state={approved ? "done" : "todo"} title="Your link goes live" sub={`vyapaarmate.com/b/${slug}`} last />
      </View>
      {others > 0 && (
        <Button tone="out" size="sm" style={{ marginTop: 16 }} onPress={() => router.push(routes.business.chooseShop)} testID="other-businesses">
          Switch to another business
        </Button>
      )}
      {!approved && (
        <Panel style={{ paddingVertical: 14, paddingHorizontal: 16, marginTop: 24 }}>
          <Text weight={600}>Meanwhile, set up your menu</Text>
          <Text size={14} style={{ marginTop: 4 }}>
            Nothing is public until you are approved
          </Text>
          <Button tone="ink" size="sm" style={{ marginTop: 12 }} onPress={() => router.push(routes.business.join.menu)}>
            Add menu items
          </Button>
        </Panel>
      )}
      {!approved && !changes && SYNC_MODE === "demo" && (
        <Text size={13} muted style={{ marginTop: 16 }}>
          Demo: the team can review this in the team console, Approvals. Or play the team here: <Act onPress={() => void demo("approve")}>approve it</Act> or{" "}
          <Act onPress={() => void demo("changes")}>ask for changes</Act>.
        </Text>
      )}
      {SYNC_MODE === "remote" && shopId && !followed ? (
        <Text size={13} muted style={{ marginTop: 16 }}>
          Loading your shop
        </Text>
      ) : null}
    </Screen>
  );
}

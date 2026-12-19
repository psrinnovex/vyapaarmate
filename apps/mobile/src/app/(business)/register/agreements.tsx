import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Act, Button, Card, ErrorText, haptic, Muted, Screen, Text, Tick, toast } from "@/ui";
import { becomeOwnerOf, currentAccount, SYNC_MODE, useClient } from "@/sync";
import { routes } from "@/routes";
import { TitleHead } from "@/screens/business/forms";
import { CHECKS } from "@/screens/business/checks";
import { registerArgs } from "@/screens/business/join/logic";
import { JoinLoading, openSite, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";

type AgreeKey = "agreeSeller" | "agreeData" | "agreePrivacy";
const CARDS: { key: AgreeKey; title: string; sub: string; path: string }[] = [
  { key: "agreeSeller", title: "Seller agreement", sub: "What we do, what you do, fees, ending the agreement", path: "/seller-agreement" },
  { key: "agreeData", title: "Data processing terms", sub: "Your customers' data is yours; we only process it for you", path: "/seller-agreement#s6" },
  { key: "agreePrivacy", title: "Privacy notice", sub: "What we keep about you as an owner", path: "/privacy" },
];

/**
 * B09 Agreements: the owner ticks each one, then "Send for approval" registers the shop
 * (shop.register). With real data the server makes this person its owner; the phone then follows
 * the new shop while a VyapaarMate admin checks it (B10).
 */
export default function RegisterAgreements() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const client = useClient();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!loaded) return <JoinLoading />;

  const missing = (key: AgreeKey | "agreeTrue") => tried && !d[key];
  const submit = async () => {
    setTried(true);
    if (busy) return;
    if (!d.agreeSeller || !d.agreeData || !d.agreePrivacy || !d.agreeTrue) {
      haptic.error();
      return;
    }
    if (SYNC_MODE === "remote" && !currentAccount()) {
      toast("Check your phone number first: we sign you in with it", { tone: "bad" });
      router.push(routes.business.join.verify);
      return;
    }
    // Answers saved by an older version could lack the shop's mobile: step 3 asks for it.
    if (!d.shopId && CHECKS.mobile(d.phone)) {
      haptic.error();
      toast("Add your shop's mobile number first", { tone: "bad" });
      router.push(routes.business.join.shop);
      return;
    }
    setBusy(true);
    let shopId = d.shopId;
    if (!shopId) {
      const result = client.mutate("shop.register", registerArgs(d));
      if (!result.ok) {
        setBusy(false);
        return; // The engine shows why.
      }
      // Real data: the server can still refuse (more businesses than the plan covers, registrations
      // paused) and the engine shows why, so the owner stays here. No answer yet (offline): it is sent later.
      if (SYNC_MODE === "remote") {
        const answer = await Promise.race([client.answered(result.id), new Promise<null>((done) => setTimeout(() => done(null), 20_000))]);
        if (answer && !answer.ok) {
          haptic.error();
          setBusy(false);
          return;
        }
      }
      shopId = `s_${result.id}`;
    }
    joinStore.set({ shopId, submittedAt: Date.now(), review: "waiting", reviewNote: "" });
    haptic.success();
    if (SYNC_MODE === "remote") {
      // A paid plan chosen at sign-up is paid now that the business exists (B08), then B10.
      const pay = d.payAfterRegister ? routes.business.join.pay({ plan: d.payPlan }) : null;
      void becomeOwnerOf(shopId).finally(() => {
        setBusy(false);
        router.push(routes.business.join.waiting);
        if (pay) router.push(pay);
      });
      return;
    }
    setTimeout(() => {
      setBusy(false);
      router.push(routes.business.join.waiting);
    }, 350);
  };

  return (
    <Screen
      pad={[48, 18, 0]}
      dock={
        <>
          <Button size="lg" full busy={busy} onPress={() => void submit()} haptic="none" testID="send-for-approval">
            Send for approval
          </Button>
          <Muted size={13} center>
            We usually check within one working day
          </Muted>
        </>
      }
    >
      <TitleHead title="Agreements" back={routes.business.join.plan} step={8} />
      <Muted size={14} style={{ marginTop: 8 }}>
        Tick each one yourself
      </Muted>
      {CARDS.map((c) => (
        <Card key={c.key} style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 }}>
          <Tick on={d[c.key]} onChange={(on) => joinStore.set({ [c.key]: on } as Partial<typeof d>)}>
            <View>
              <Text weight={600} lh={1.4}>
                {c.title}
              </Text>
              <Muted size={14}>{c.sub}</Muted>
            </View>
          </Tick>
          <View style={{ marginLeft: 32, marginTop: 4 }}>
            <Text size={14}>
              <Act onPress={() => openSite(c.path)}>Read it</Act>
            </Text>
          </View>
          {missing(c.key) ? <ErrorText style={{ marginLeft: 32, marginTop: 4 }}>{`Tick the ${c.title} to send your shop for approval.`}</ErrorText> : null}
        </Card>
      ))}
      <View style={{ marginTop: 16 }}>
        <Tick on={d.agreeTrue} onChange={(agreeTrue) => joinStore.set({ agreeTrue })}>
          The details I gave are true, and I&apos;m 18 or older
        </Tick>
        {missing("agreeTrue") ? <ErrorText style={{ marginLeft: 32, marginTop: 4 }}>Confirm this to send your details.</ErrorText> : null}
      </View>
    </Screen>
  );
}

import { useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { date, time } from "@shared/sync/format";
import { Act, Arrive, Button, Card, Chip, ErrorText, haptic, Muted, Screen, Slip, Text, toast } from "@/ui";
import { SYNC_MODE, useClient } from "@/sync";
import { routes } from "@/routes";
import { DockButton, TitleHead } from "@/screens/business/forms";
import { fixItems, legalNameOf, type FixTarget } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";

const FIX: Record<FixTarget, Href> = {
  shop: routes.business.join.shop,
  documents: routes.business.join.documents,
  legal: routes.business.join.legal,
  legalClinic: routes.business.join.legalClinic,
};

/** B11 Things to fix: what the team asked for; each item turns Fixed once its answer changes. */
export default function RegisterChanges() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const client = useClient();
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return <JoinLoading />;

  const items = fixItems(d);
  const open = items.filter((i) => !i.fixed && i.key !== "note");
  const title = open.length === 0 ? "All fixed" : open.length === 1 ? "1 thing to fix" : `${open.length} things to fix`;
  const at = d.reviewAt;

  const send = () => {
    if (open.length) {
      haptic.error();
      setError(`Fix the ${open.length === 1 ? "item" : `${open.length} items`} marked Needs change first.`);
      return;
    }
    // Real data: the shop goes back into the team's review list, with the corrected legal name
    // (new documents were already sent).
    if (SYNC_MODE === "remote" && d.shopId) {
      const legalName = d.reviewSnap && legalNameOf(d) !== d.reviewSnap.legalName ? legalNameOf(d) : undefined;
      const result = client.mutate("shop.resubmit", legalName ? { shopId: d.shopId, legalName } : { shopId: d.shopId });
      if (!result.ok) {
        haptic.error();
        setError(result.error);
        return;
      }
    }
    joinStore.set({ review: "waiting", submittedAt: Date.now(), reviewSnap: null, worldStatus: null });
    haptic.success();
    toast("Sent again. We'll check it within one working day.", { tone: "ok" });
    router.dismissTo(routes.business.join.waiting);
  };

  return (
    <Screen
      pad={[48, 18, 0]}
      dock={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <DockButton onPress={send}>Send again</DockButton>
          <Text size={13} muted center>
            Questions? <Act onPress={() => router.push(routes.business.help)}>Chat with us</Act>
          </Text>
        </>
      }
    >
      <TitleHead title={title} back={routes.business.join.waiting} />
      <Muted size={14} style={{ marginTop: 2 }}>
        {`Checked by the VyapaarMate team, ${at ? `${date(at).replace(/ \d{4}$/, "")}, ${time(at)}` : "26 Nov, 4:10 pm"}`}
      </Muted>
      {items.map((it) => {
        const Box = it.fixed ? Card : Slip;
        return (
          <Box key={it.key} style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text weight={600} style={{ flexShrink: 1 }}>
                {it.title}
              </Text>
              {it.key === "note" ? (
                <Chip tone="new">From the team</Chip>
              ) : (
                <Arrive key={String(it.fixed)} from="fade">
                  <Chip tone={it.fixed ? "ok" : "bad"}>{it.fixed ? "Fixed" : "Needs change"}</Chip>
                </Arrive>
              )}
            </View>
            <Text size={14} lh={1.4} style={{ marginTop: 4 }}>
              <Text muted>Reviewer:</Text> {it.note}
            </Text>
            {!it.fixed && it.to ? (
              <Button tone="out" size="sm" style={{ marginTop: 12 }} onPress={() => router.push(FIX[it.to!])}>
                Fix this
              </Button>
            ) : null}
          </Box>
        );
      })}
      <Card style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text weight={600}>Business UPI ID</Text>
          <Chip tone="ok">Fixed</Chip>
        </View>
        <Text size={14} lh={1.4} style={{ marginTop: 4 }}>
          <Text muted>Reviewer:</Text> Matches the PAN name. Thanks.
        </Text>
      </Card>
    </Screen>
  );
}

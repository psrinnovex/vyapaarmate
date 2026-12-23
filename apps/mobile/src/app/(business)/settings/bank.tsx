import { useState } from "react";
import { View } from "react-native";
import { date, time } from "@shared/sync/format";
import { Act, Arrive, Button, Card, Chip, color, ErrorText, Field, haptic, Muted, Otp, Screen, Sheet, Text, toast } from "@/ui";
import { SYNC_MODE, useClient } from "@/sync";
import type { Shop } from "@shared/sync/model";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { KeyLines, Note, SwitchRow, TitleHead } from "@/screens/business/forms";
import { LeaveGuard, SaveBar, useBoard, useKeptAction, useShop } from "@/screens/business/settings/board";
import { GatewayCard } from "@/screens/business/settings/gateway-card";

const DEMO_CODE = "481920";
const DEFAULTS = { cashAtTheCounter: true };
const remote = SYNC_MODE === "remote";

/**
 * B44 Getting paid (owner only): the business UPI ID, cash at the counter, and the shop's own
 * Cashfree account (real on real data). A real shop's new UPI ID goes through shop.update: an
 * approved shop's waits for the VyapaarMate team to check it, as on the website. The demo shows
 * the code and the 24-hour wait.
 */
export default function BankSettings() {
  const board = useBoard("B44", DEFAULTS);
  const shop = useShop();
  return (
    <Screen pad={[48, 16, 0]} dock={board.dirty ? <SaveBar board={board} /> : undefined}>
      <TitleHead title="Getting paid" back={routes.business.more} right={<Chip tone="ink">Owner only</Chip>} />
      <UpiCard current={remote ? (shop?.upi ?? "") : "srisaitiffins@demo"} name={(shop?.name ?? "Sri Sai Tiffins").toUpperCase()} shop={remote ? shop : undefined} />
      <SwitchRow title="Cash at the counter" divider={false} on={board.get<boolean>("cashAtTheCounter")} onChange={(on) => board.set("cashAtTheCounter", on)} />
      {remote ? (
        <GatewayCard />
      ) : (
        <Card style={{ padding: 16, marginTop: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Text weight={600}>Your Cashfree account</Text>
            <Chip tone="ok">Connected</Chip>
          </View>
          <Text size={14} style={{ marginTop: 4 }}>
            Payments confirm by themselves; cards and netbanking turned on. Settles to HDFC ••4417 next working day.
          </Text>
        </Card>
      )}
      <Note style={{ marginTop: 12 }}>
        {remote
          ? "A new UPI ID is checked by the VyapaarMate team before customers pay it, which protects you from someone swapping it"
          : "Changing the UPI ID asks for a code on your phone, waits 24 hours, and tells every staff member. It protects you from someone swapping it."}
      </Note>
      <LeaveGuard board={board} />
    </Screen>
  );
}

interface PendingUpi {
  upi: string;
  at: number;
}

function UpiCard({ current, name, shop }: { current: string; name: string; shop?: Shop }) {
  const client = useClient();
  const [pending, setPending] = useKeptAction<PendingUpi | null>("upiPending", null);
  const change = shop?.pendingChange && !shop.pendingChange.declined ? shop.pendingChange.patch : {};
  const waiting = "upi" in change ? (change.upi ?? "") : null;
  const approved = shop?.status === "APPROVED";
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<"id" | "code">("id");
  const [upi, setUpi] = useState("");
  const [tried, setTried] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const problem = CHECKS.upi(upi) ?? (upi.trim().toLowerCase() === current.toLowerCase() ? "That's the UPI ID you use now." : null);
  const when = pending ? pending.at + 86_400_000 : 0;

  const next = () => {
    setTried(true);
    if (problem) return haptic.error();
    if (!remote) return setStage("code");
    if (!shop || !client.mutate("shop.update", { shopId: shop.id, patch: { upi: upi.trim() } }).ok) return; // the engine shows why
    setOpen(false);
    haptic.success();
    toast(approved ? "Sent to the VyapaarMate team, customers pay the new UPI ID once they check it" : "Saved, customers pay this UPI ID from now on", { tone: "ok", ms: 4500 });
  };

  return (
    <Card style={{ padding: 16, marginTop: 8 }}>
      <KeyLines
        lines={[
          ["Business UPI ID", current || "Not added"],
          ["Name it shows", name],
          ...(remote ? [] : ([["Checked", "24 Nov, ₹1 test"]] as [string, string][])),
          ...(waiting !== null ? ([["Waiting for the team", waiting]] as [string, string][]) : []),
        ]}
      />
      {!remote && pending ? (
        <Arrive from="fade">
          <View style={{ flexDirection: "row", gap: 12, justifyContent: "space-between", backgroundColor: color.pendingBg, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginTop: 8 }}>
            <Text size={14} color="#5C3D00" style={{ flex: 1 }}>
              Changing to <Text weight={600}>{pending.upi}</Text> on {date(when).replace(/ \d{4}$/, "")}, {time(when)}. Staff have been told.
            </Text>
            <Text size={14} color="#5C3D00">
              <Act
                onPress={() => {
                  const before = pending;
                  setPending(null);
                  toast("UPI change cancelled", { action: { label: "Undo", onPress: () => setPending(before) } });
                }}
              >
                Cancel it
              </Act>
            </Text>
          </View>
        </Arrive>
      ) : null}
      <Button
        tone="out"
        size="sm"
        style={{ marginTop: 12 }}
        onPress={() => {
          setUpi("");
          setTried(false);
          setCodeError(null);
          setStage("id");
          setOpen(true);
        }}
      >
        Change UPI ID
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Change UPI ID" title="Change UPI ID">
        <View style={{ gap: 12 }}>
          {stage === "id" ? (
            <>
              <Field
                label="New business UPI ID"
                value={upi}
                onChangeText={(v) => setUpi(v.trim())}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="yourshop@okaxis"
                returnKeyType="next"
                onSubmitEditing={next}
                hint={remote ? (approved ? "The VyapaarMate team checks it before customers pay it" : undefined) : "We send ₹1 to it and check the name it comes back with"}
                error={tried ? problem : null}
              />
              <Button size="lg" full onPress={next} haptic="none">
                {remote ? (approved ? "Send for checking" : "Save") : "Send me the code"}
              </Button>
            </>
          ) : (
            <>
              <Text weight={600}>Code sent to your phone</Text>
              <Otp
                autoFocus
                height={52}
                fontSize={24}
                label="6-digit code to change the UPI ID"
                error={Boolean(codeError)}
                onChange={(code) => code.length < 6 && codeError && setCodeError(null)}
                onComplete={(code) => {
                  if (code !== DEMO_CODE) {
                    setCodeError("That code is not right. Check the message and try again.");
                    return;
                  }
                  setPending({ upi: upi.trim(), at: Date.now() });
                  setOpen(false);
                  haptic.success();
                  toast("Change starts in 24 hours. Every staff member was told.", { tone: "ok", ms: 4500 });
                }}
              />
              {codeError ? <ErrorText>{codeError}</ErrorText> : null}
              <Muted size={13}>{`Demo: the code is ${DEMO_CODE}`}</Muted>
            </>
          )}
          <Button tone="ghost" full onPress={() => setOpen(false)}>
            Cancel
          </Button>
        </View>
      </Sheet>
    </Card>
  );
}

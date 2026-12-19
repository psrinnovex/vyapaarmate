import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { phone as fmtPhone } from "@shared/sync/format";
import { Button, color, ErrorText, haptic, Muted, Otp, Panel, Screen, Text, toast, type OtpHandle } from "@/ui";
import { checkDeletionCode, codesByEmail, confirmDeletion, deletionPlan, sendDeletionCode, SYNC_MODE, unregisterPushToken, useAccount, useCodeRoutes, type DeletionPlan } from "@/sync";
import { routes } from "@/routes";
import { Bullets } from "@/screens/customer/account-kit";
import { Note, TitleHead } from "@/screens/business/forms";

/** What deleting does, as the server worked it out for this account. */
function consequences(plan: DeletionPlan) {
  if (plan.role === "staff") return [`You leave ${plan.team ?? "your business"}'s team`, "Your sign-in is deleted on every device", "Bills you made stay with the business"];
  if (plan.role === "customer") return ["Your profile, saved shops and consent choices are deleted", "Bills for past orders stay with the shops, without your login"];
  const n = plan.businesses.length;
  return [
    n ? `${plan.businesses.map((b) => b.name).join(", ")} ${n === 1 ? "closes and leaves" : "close and leave"} the VyapaarMate apps and website` : "You have no open business, so only your sign-in goes",
    "Your plan and UPI AutoPay stop, with no charge after today",
    "Payment keys are removed, and your staff leave the team",
    "Bills, payments and GST invoices stay as tax law requires",
  ];
}

/**
 * Delete my account (owners and staff): what goes with it, from the server, then a code to the
 * phone or email on the account, then deletion at once (server/deletion.ts). Not while orders or a
 * customer's payment are still open.
 */
export default function DeleteMyAccount() {
  const { account } = useAccount();
  const byEmail = codesByEmail(useCodeRoutes());
  const to = byEmail ? (account?.email ?? null) : (account?.phone ?? null);
  const [plan, setPlan] = useState<DeletionPlan | null>(null);
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState<{ otpId: string; devCode?: string } | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const otp = useRef<OtpHandle>(null);

  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    deletionPlan()
      .then((p) => live && setPlan(p))
      .catch((error: unknown) => live && setFailure(error instanceof Error ? error.message : "That didn't load, so try again"));
    return () => {
      live = false;
    };
  }, [tries]);
  const load = () => {
    setFailure("");
    setTries((n) => n + 1);
  };

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailure("");
    try {
      await fn();
    } catch (error) {
      haptic.error();
      setFailure(error instanceof Error ? error.message : "That didn't work, so try again");
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      if (!to) throw new Error(byEmail ? "Your account has no email, so write to us from Help" : "Your account has no phone, so write to us from Help");
      setSent(await sendDeletionCode(to));
      otp.current?.clear();
      toast(`A code is on its way to ${shown}`, { tone: "ok" });
    });
  const check = (code: string) =>
    run(async () => {
      if (!sent || !to) return;
      const checked = await checkDeletionCode(sent.otpId, to, code);
      setPlan(checked);
      if (!checked.blocked) setTicket(checked.ticket);
    });
  const remove = () =>
    run(async () => {
      if (!ticket) return;
      await unregisterPushToken();
      await confirmDeletion(ticket);
      haptic.success();
      toast(SYNC_MODE === "demo" ? "Demo: nothing was deleted" : "Your account is deleted", { tone: "ok", ms: 5000 });
      if (router.canDismiss()) router.dismissAll();
      router.replace(routes.business.signIn);
    });

  const shown = !to ? "" : byEmail ? to : fmtPhone(to);
  const keep = () => (router.canGoBack() ? router.back() : router.replace(routes.business.more));
  const dock = !plan || plan.blocked ? null : ticket ? (
    <>
      <Button tone="danger" size="lg" full busy={busy} onPress={() => void remove()} haptic="warning" testID="delete-now">
        Delete my account
      </Button>
      <Button tone="ghost" size="sm" full onPress={keep}>
        Keep my account
      </Button>
    </>
  ) : !sent ? (
    <>
      <Button tone="danger" size="lg" full busy={busy} onPress={() => void send()} testID="delete-send">
        Send code
      </Button>
      <Button tone="ghost" size="sm" full onPress={keep}>
        Keep my account
      </Button>
    </>
  ) : null;

  return (
    <Screen pad={[48, 16, 0]} dock={dock}>
      <TitleHead title="Delete my account" back={routes.business.more} />
      {!plan ? (
        failure ? (
          <View style={{ marginTop: 12, gap: 12 }}>
            <ErrorText>{failure}</ErrorText>
            <Button tone="out" onPress={load}>
              Try again
            </Button>
          </View>
        ) : (
          <Muted style={{ marginTop: 12 }}>Checking what goes with your account</Muted>
        )
      ) : (
        <>
          <Text weight={600} style={{ marginTop: 8 }}>
            What happens
          </Text>
          <Bullets style={{ marginTop: 8 }} items={consequences(plan)} />
          {plan.blocked ? (
            <>
              <Note tone="pending" style={{ marginTop: 16 }}>
                {plan.blocked}
              </Note>
              <Button tone="out" style={{ marginTop: 12 }} busy={busy} onPress={() => void run(async () => setPlan(await deletionPlan()))}>
                Check again
              </Button>
            </>
          ) : ticket ? (
            <Panel style={{ padding: 16, marginTop: 16, borderColor: color.alert }}>
              <Text size={15} lh={1.5} weight={600}>
                Code checked; deleting can&apos;t be undone
              </Text>
              <Muted style={{ marginTop: 4 }}>You can make a new account later with the same {byEmail ? "email" : "number"}</Muted>
            </Panel>
          ) : sent ? (
            <View style={{ marginTop: 16 }}>
              <Text>
                Enter the code we sent to <Text weight={600}>{shown}</Text>
              </Text>
              <Otp ref={otp} autoFocus error={Boolean(failure)} onChange={() => failure && setFailure("")} onComplete={(value) => void check(value)} style={{ marginTop: 12 }} />
              {sent.devCode ? (
                <Text size={13} muted style={{ marginTop: 8 }} testID="dev-code">
                  Testing: your code is {sent.devCode}
                </Text>
              ) : SYNC_MODE === "demo" ? (
                <Muted style={{ marginTop: 8 }}>Demo: any 6 digits work</Muted>
              ) : null}
              <Button tone="ghost" size="sm" style={{ marginTop: 8, alignSelf: "flex-start" }} onPress={() => void send()}>
                Send a new code
              </Button>
            </View>
          ) : (
            <Panel style={{ padding: 16, marginTop: 16 }}>
              <Text size={14} lh={1.5}>
                {to ? `We send a code to ${shown} to make sure it's you` : byEmail ? "Your account has no email, so write to us from Help to delete it" : "Your account has no phone, so write to us from Help to delete it"}
              </Text>
            </Panel>
          )}
          {failure ? <ErrorText style={{ marginTop: 8 }}>{failure}</ErrorText> : null}
        </>
      )}
    </Screen>
  );
}

import { Screen } from "@/ui";
import { routes } from "@/routes";
import { Note, TitleHead } from "@/screens/business/forms";
import { SYNC_MODE } from "@/sync";
import { ChangePlanCards } from "@/screens/business/settings/plan";
import { LiveChangePlan } from "@/screens/business/settings/plan-live";

/** B60 Change plan: Pro, Growth or Free, monthly or yearly. Moving to Free opens B61. */
export default function ChangePlan() {
  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead title="Change plan" back={routes.business.settings.plan} />
      {SYNC_MODE === "remote" ? <LiveChangePlan /> : <ChangePlanCards />}
      <Note style={{ marginTop: 12 }}>Moving up starts now, with credit for the days you have paid for. Moving down takes effect when this period ends. Your data, link and QR stay the same on every plan.</Note>
    </Screen>
  );
}

import { Screen } from "@/ui";
import { routes } from "@/routes";
import { Note, TitleHead } from "@/screens/business/forms";
import { ChangePlanCards } from "@/screens/business/settings/plan";

/** B60 Change plan: Pro, Growth or Free, monthly or yearly. Moving to Free opens B61. */
export default function ChangePlan() {
  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead title="Change plan" back={routes.business.settings.plan} />
      <ChangePlanCards />
      <Note style={{ marginTop: 12 }}>Moving down takes effect at the end of your free period. Your data, link and QR stay the same on every plan.</Note>
    </Screen>
  );
}

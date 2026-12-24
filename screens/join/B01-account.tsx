import { InvitedOnly } from "@/screens/site/parts/invite-check";
import { AccountStep } from "./parts/account";
import { InviteFirst } from "./parts/soon";

/** B01 Create your account. The working step lives in parts/account.tsx; before launch only invited shops reach it. */
export default function ScreenB01Account() {
  return (
    <InvitedOnly ask={<InviteFirst />}>
      <AccountStep />
    </InvitedOnly>
  );
}

export const title = "Create your account";

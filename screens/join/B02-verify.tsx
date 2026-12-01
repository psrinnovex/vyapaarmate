import { VerifyStep } from "./parts/account";

/** B02 Verify phone and email. The working step lives in parts/account.tsx. */
export default function ScreenB02Verify() {
  return <VerifyStep />;
}

export const title = "Verify phone and email";

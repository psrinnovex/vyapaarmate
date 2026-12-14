import { LegalDocPage } from "./parts/legal-doc";

/** W16 Seller agreement: the words are in features/legal.ts, shared with the phone apps. */
export default function ScreenW16SellerAgreement() {
  return <LegalDocPage doc="seller" />;
}

import { PhoneScreen } from "@/ui/vm";
import { Services, ServicesDock } from "./parts/services";

/** C03 Choose a consultation (clinic) */
export default function Screen({ slug }: { slug: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<ServicesDock slug={slug} />}>
      <Services slug={slug} />
    </PhoneScreen>
  );
}

export const title = "Choose a consultation (clinic)";

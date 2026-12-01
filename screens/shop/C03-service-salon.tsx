import { PhoneScreen } from "@/ui/vm";
import { Services, ServicesDock } from "./parts/services";

/** C03 Choose a service (salon) */
export default function Screen({ slug, service }: { slug: string; service?: string }) {
  return (
    <PhoneScreen area="shop" pad="48px 16px 0" bottom={<ServicesDock slug={slug} />}>
      <Services slug={slug} preselect={service} />
    </PhoneScreen>
  );
}

export const title = "Choose a service (salon)";

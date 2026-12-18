import { PhoneScreen } from "@/ui/vm";
import { BusinessesLive } from "./parts/businesses";

/** B66 Your businesses: switch between them, or add another. */
export default function ScreenB66Businesses() {
  return (
    <PhoneScreen area="console" pad="52px 18px 24px">
      <BusinessesLive />
    </PhoneScreen>
  );
}

export const title = "Your businesses";

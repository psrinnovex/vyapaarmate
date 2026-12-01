import { PhoneScreen } from "@/ui/vm";
import { Queue } from "./parts/places";

/** C31 My place in the queue (live) */
export default function Screen({ slug }: { slug: string }) {
  return (
    <PhoneScreen area="shop" night pad="48px 20px 0">
      <Queue slug={slug} />
    </PhoneScreen>
  );
}

export const title = "My place in the queue";
